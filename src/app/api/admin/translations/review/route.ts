import { validatedPolicy } from '@/lib/server/translation-memory';
import { localeCode } from '@/lib/i18n/publication';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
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
  operator: string,
  { action, locale }: Cmd,
  { key, revision, version }: Cmd['fields'][number],
) {
  return prisma.$transaction(
    async db => {
      const row = (await inventory(db, locale)).rows.find(f => f.key === key);
      if (!row || row.revision !== revision) throw new FieldError('STALE');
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
              in: [
                'publish',
                'restore',
                'prior',
                'prior-draft',
                'save',
                'verify',
              ],
            },
          },
        });
        if (!prior?.text || prior.text === row.text)
          throw new FieldError('STALE');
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
        if (!previous || previous.text === row.text)
          throw new FieldError('STALE');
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
          decision = await recordDecision(
            db,
            row,
            operator,
            action,
            row.candidate,
          );
        }
      }
      await audit(
        db,
        operator,
        `translation.${locale}.${action}`,
        key,
        decision.id,
      );
      return resource;
    },
    { isolationLevel: 'Serializable' },
  );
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
    const cmd = command.parse(await req.json());
    await requireTranslationLocale(cmd.locale);
    const results = [];
    const changed = new Set<string>();
    for (const item of cmd.fields) {
      const { key } = item;
      try {
        const resource = await apply(user.id, cmd, item);
        if (cmd.action === 'publish' || cmd.action === 'restore')
          changed.add(resource.split(':')[0]);
        results.push({ key });
      } catch (e) {
        if (e instanceof Error && 'status' in e && e.status === 403) throw e;
        const error =
          e instanceof FieldError
            ? e.message
            : e instanceof Error && e.message === 'FORMAT'
              ? 'FORMAT'
              : e instanceof z.ZodError
                ? 'FORMAT'
                : e instanceof Error &&
                    'code' in e &&
                    ['P2034', 'P2025', 'P2002'].includes(String(e.code))
                  ? 'STALE'
                  : 'UNAVAILABLE';
        await prisma.$transaction(db =>
          audit(
            db,
            user.id,
            `translation.${cmd.locale}.${cmd.action}`,
            key,
            item.revision,
            'FAILED',
            error,
          ),
        );
        results.push({ key, error });
      }
    }
    if (changed.size) {
      revalidatePath('/' + cmd.locale);
      if (
        [...changed].some(k =>
          [
            'category',
            'product',
            'image',
            'variant',
            'attribute',
            'detail',
          ].includes(k),
        )
      ) {
        revalidatePath('/products');
        revalidatePath('/products/[id]', 'page');
      }
      if (
        [...changed].some(k =>
          [
            'settings',
            'search',
            'prompt',
            'section',
            'link',
            'page',
            'announcement',
            'brand',
          ].includes(k),
        )
      )
        revalidatePath('/', 'layout');
    }
    return Response.json({ results });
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
