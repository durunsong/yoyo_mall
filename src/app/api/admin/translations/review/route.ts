import { validatedPolicy } from '@/lib/server/translation-memory';
import { localeCode } from '@/lib/i18n/publication';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { version as digest } from '@/lib/server/catalog-content';
import { flushReleases } from '@/lib/server/translation-refresh';
import { missingIdentity } from '@/lib/i18n/review';
import type { ReviewRow } from '@/lib/server/translation-publish';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { inventory } from '@/lib/server/translation-inventory';
import { reviewFailure } from '@/lib/i18n/review';
import {
  recordDecision,
  publishTranslation,
  FieldError,
} from '@/lib/server/translation-publish';
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const command = z
  .object({
    action: z.enum([
      'approve',
      'reject',
      'publish',
      'restore',
      'unlock',
      'recover',
    ]),
    locale: localeCode,
    fields: z
      .array(
        z
          .object({
            key: hash,
            locale: localeCode.optional(),
            revision: hash,
            version: z.number().int().positive().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict();
type Cmd = z.infer<typeof command>;
async function apply(
  db: Prisma.TransactionClient,
  row: ReviewRow,
  operator: string,
  { action, locale }: Cmd,
  { key, revision, version }: Cmd['fields'][number],
) {
  if (row.revision !== revision) throw new FieldError('STALE');
  const { resource, field, sourceVersion } = row;
  let decision;
  if (action === 'unlock') {
    if (!row.locked) throw new FieldError('STALE');
    const ref = { resource, field, locale };
    await db.translationWork.upsert({
      where: { resource_field_locale: ref },
      create: {
        ...ref,
        sourceVersion,
        liveVersion: row.liveVersion,
        operator,
        state: 'saved',
        origin: row.origin,
        locked: false,
      },
      update: { locked: false, revision: { increment: 1 }, operator },
    });
    decision = await recordDecision(
      db,
      row,
      operator,
      action,
      row.candidate || row.text,
    );
  } else if (action === 'recover') {
    // Historical text with unknown or outdated source is never restored live.
    if (!row.catalog || row.candidate || !version)
      throw new FieldError('REVIEW');
    const prior = await db.translationDecision.findFirst({
      where: {
        id: version,
        key,
        resource,
        field,
        locale,
        action: {
          in: ['publish', 'restore', 'prior', 'prior-draft', 'save', 'verify'],
        },
      },
    });
    if (!prior?.text || prior.text === row.text) throw new FieldError('STALE');
    const ref = { resource, field, locale };
    const values = {
      sourceVersion,
      liveVersion: row.liveVersion,
      operator,
      state: 'draft',
      origin: 'manual',
      locked: true,
      preparationKey: null,
      draft: prior.text,
    };
    await db.translationWork.upsert({
      where: { resource_field_locale: ref },
      create: { ...ref, ...values },
      update: { ...values, revision: { increment: 1 } },
    });
    decision = await recordDecision(
      db,
      { ...row, origin: 'manual' },
      operator,
      action,
      prior.text,
      prior.id,
    );
  } else if (action === 'restore') {
    if (!version || row.candidate) throw new FieldError('REVIEW');
    const previous = await db.translationDecision.findFirst({
      where: {
        key,
        resource,
        field,
        locale,
        sourceVersion,
        id: version,
        action: { in: ['publish', 'restore', 'prior', 'verify'] },
      },
    });
    if (!previous || previous.text === row.text) throw new FieldError('STALE');
    decision = await publishTranslation(
      db,
      row,
      operator,
      previous.text,
      previous.id,
    );
  } else {
    const reason = reviewFailure(row, action);
    if (reason) throw new FieldError(reason);
    if (action === 'approve' && (row.catalog || row.preparationKey)) {
      const input = await validatedPolicy(db, row, row.candidate);
      if (row.preparationKey && row.preparationKey !== input.key)
        throw new FieldError('STALE');
    }
    if (action === 'publish')
      decision = await publishTranslation(db, row, operator, row.candidate);
    else {
      await db.translationWork.update({
        where: { resource_field_locale: { resource, field, locale } },
        data: {
          state: action === 'approve' ? 'approved' : 'rejected',
          operator,
          revision: { increment: 1 },
        },
      });
      decision = await recordDecision(db, row, operator, action, row.candidate);
    }
  }
  await audit(
    db,
    operator,
    `translation.${locale}.${action}`,
    key,
    decision.id,
  );
  return decision.text;
}

type Item = Cmd['fields'][number];
function reason(e: unknown) {
  if (e instanceof FieldError) return e.message;
  if (e instanceof z.ZodError || (e instanceof Error && e.message === 'FORMAT'))
    return 'FORMAT';
  if (
    e instanceof Error &&
    'code' in e &&
    ['P2034', 'P2025', 'P2002'].includes(String(e.code))
  )
    return 'STALE';
  return 'UNAVAILABLE';
}

async function decide(operator: string, cmd: Cmd) {
  const live = cmd.action === 'publish' || cmd.action === 'restore';
  const groups = new Map<
    string,
    { locale: string; resource: string; items: Item[] }
  >();
  const results = cmd.fields.map(
    ({ key }): { key: string; error?: string } => ({ key }),
  );
  const ids: string[] = [];
  if (new Set(cmd.fields.map(i => i.key)).size !== cmd.fields.length)
    throw Object.assign(Error('DUPLICATE'), { status: 400 });
  // Resolve ownership on the server, including previously drafted, now removed fields.
  for (const locale of new Set(cmd.fields.map(i => i.locale ?? cmd.locale))) {
    await requireTranslationLocale(locale);
    const items = cmd.fields.filter(i => (i.locale ?? cmd.locale) === locale);
    const owners = new Map(
      (
        await prisma.translationDecision.findMany({
          where: { locale, key: { in: items.map(i => i.key) } },
          select: { key: true, resource: true },
          distinct: ['key'],
        })
      ).map(d => [d.key, d.resource]),
    );
    if (items.some(i => !owners.has(i.key))) {
      for (const r of (await inventory(prisma, locale)).rows)
        owners.set(r.key, r.resource);
    }
    for (const item of items) {
      const resource = owners.get(item.key) ?? '';
      const key = JSON.stringify([locale, live ? resource : item.key]);
      const group = groups.get(key) ?? { locale, resource, items: [] };
      group.items.push(item);
      groups.set(key, group);
    }
  }
  for (const { locale, resource, items } of groups.values()) {
    const id = digest([
      operator,
      locale,
      cmd.action,
      items.map(i => [i.key, i.revision, i.version]).sort(),
    ]);
    try {
      await prisma.$transaction(
        async db => {
          if (
            live &&
            (await db.translationRefresh.findUnique({ where: { id } }))
          )
            return;
          const { rows } = await inventory(db, locale);
          const selected = [];
          for (const item of items) {
            const row = rows.find(
              r => r.key === item.key && r.resource === resource,
            );
            if (!row) throw new FieldError('STALE');
            const text = await apply(
              db,
              row,
              operator,
              { ...cmd, locale },
              item,
            );
            selected.push({ field: row.field, text });
          }
          if (live) {
            if (missingIdentity(resource, selected, rows))
              throw new FieldError('REQUIRED');
            await db.translationRefresh.create({
              data: { id, locale, resources: [resource] },
            });
          }
        },
        { isolationLevel: 'Serializable' },
      );
      if (live) ids.push(id);
    } catch (e) {
      if (e instanceof Error && 'status' in e && e.status === 403) throw e;
      if (
        live &&
        (await prisma.translationRefresh.findUnique({ where: { id } }))
      ) {
        ids.push(id);
        continue;
      }
      const error = reason(e);
      for (const { key, revision } of items) {
        await prisma.$transaction(db =>
          audit(
            db,
            operator,
            `translation.${locale}.${cmd.action}`,
            key,
            revision,
            'FAILED',
            error,
          ),
        );
        results.find(r => r.key === key)!.error = error;
      }
    }
  }
  const pending = ids.length
    ? await flushReleases(ids).catch(() => ids.length)
    : 0;
  return Response.json({ results, pending });
}
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    if (req.method === 'GET') {
      const key = hash.parse(new URL(req.url).searchParams.get('key'));
      return Response.json(
        await prisma.translationDecision.findMany({
          where: { key },
          orderBy: { id: 'desc' },
        }),
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const payload = await req.json();
    if (payload?.action === 'refresh') {
      z.object({ action: z.literal('refresh') })
        .strict()
        .parse(payload);
      await flushReleases();
      return Response.json({
        pending: await prisma.translationRefresh.count({
          where: { flushedAt: null },
        }),
      });
    }
    return await decide(user.id, command.parse(payload));
  } catch (e) {
    const status =
      e instanceof z.ZodError || e instanceof SyntaxError
        ? 400
        : e instanceof Error && 'status' in e && typeof e.status === 'number'
          ? e.status
          : 503;
    return Response.json({ error: 'UNAVAILABLE' }, { status });
  }
}
export const GET = handle;
export const POST = tracked(handle);
