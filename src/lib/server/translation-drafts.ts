import { serviceKind } from './service-copy';
import { merchandisingKind } from './merchandising';
import { automaticAlt } from '../i18n/review';
import { publishTranslation, recordDecision } from './translation-publish';
import { markSent, settle } from './translation-budget';
import { isAdmin } from '../admin-access';
import { z } from 'zod';
import type { Prisma, TranslationTask } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { plan, policy } from './translation-memory';
import { automaticTargets } from './translation-intents';
import { allowedDraft, prepareCopy } from '../i18n/draft-protection';
import type { Locale } from '../i18n/locale';
import { inventory } from './translation-inventory';
import type { Scan } from './catalog-inventory';
import { version } from './catalog-content';
import { audit } from './admin-audit';

import {
  choose,
  deliver,
  endpoints,
  isolated,
  sensitive,
  serviceScope,
} from './translation-providers';
export function draftingEnabled() {
  return !!Object.keys(endpoints()).length;
}
// Legacy fixture is never a fallback for a configured or real transport.
async function translate(text: string, locale: string) {
  if (!isolated()) throw Error('DISABLED');
  const response = await fetch('http://127.0.0.1:35084/', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(1500),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale, text }),
  });
  if (!response.ok)
    throw Error(response.status === 429 ? 'RATE_LIMIT' : 'UNAVAILABLE');
  const value = z
    .object({ text: z.string().max(50000) })
    .strict()
    .safeParse(await response.json().catch(() => null));
  if (!value.success) throw Error('FORMAT');
  return value.data.text;
}
const serial = { isolationLevel: 'Serializable' as const };
function conflict(): never {
  throw Object.assign(Error('STALE'), { status: 409 });
}
type Mode = 'backfill' | 'start' | 'automatic' | 'retranslate';
function preparation(id: string): Scan {
  return { kind: 'product', id, scope: 'preparation', limit: 1 };
}
export async function startDrafts(
  operator: string,
  batch: string,
  locale: Locale,
  fields: { key: string; revision: string }[],
  productId?: string,
  triggerMode: Mode = 'start',
) {
  return prisma.$transaction(
    db => enqueue(db, operator, batch, locale, fields, productId, triggerMode),
    serial,
  );
}
export async function enqueue(
  db: Prisma.TransactionClient,
  operator: string,
  batch: string,
  locale: Locale,
  fields: { key: string; revision: string }[],
  productId: string | undefined,
  triggerMode: Mode,
  snapshot?: Awaited<ReturnType<typeof inventory>>,
) {
  if (new Set(fields.map(f => f.key)).size !== fields.length) conflict();
  const existing = await db.translationTask.findMany({ where: { batch } });
  if (existing.length) {
    if (
      existing.length !== fields.length ||
      !existing.every(
        t =>
          t.operator === operator &&
          t.productId === (productId ?? null) &&
          t.triggerMode === triggerMode &&
          t.locale === locale &&
          fields.some(f => f.key === t.key && f.revision === t.revision),
      )
    )
      conflict();
    return batch;
  }
  const { rows } =
    snapshot ??
    (await inventory(
      db,
      locale,
      productId ? preparation(productId) : undefined,
    ));
  const services = await db.translationService.findMany({
    where: { locale },
  });
  const index = new Map(rows.map(row => [row.key, row]));
  const data = fields.map(({ key, revision }) => {
    const row = index.get(key);
    if (
      !row ||
      row.revision !== revision ||
      !(productId || triggerMode === 'backfill'
        ? prepareCopy(row, triggerMode === 'retranslate')
        : allowedDraft(row))
    )
      conflict();
    const { field, resource, sourceVersion } = row;
    const kind = resource.split(':')[0];
    const strategy = services.find(s => s.scope === serviceScope(kind));
    const strategyRevision = strategy?.revision ?? 0;
    const lane = choose(strategy?.mode ?? 'manual', kind, field) ?? 'local';
    return {
      businessKey: version([
        resource,
        field,
        sourceVersion,
        locale,
        strategyRevision,
        lane,
        ...(triggerMode === 'retranslate' ? [batch] : []),
      ]),
      productId,
      triggerMode,
      strategyRevision,
      lane,
      priority:
        triggerMode === 'backfill'
          ? field === 'name'
            ? -1
            : -2
          : fields.length === 1
            ? 10
            : 0,
      batch,
      key,
      operator,
      locale,
      resource,
      field,
      sourceVersion,
      revision,
    };
  });
  const prior = await db.translationTask.findMany({
    where: { locale, key: { in: fields.map(f => f.key) } },
    select: {
      key: true,
      operator: true,
      batch: true,
      receipt: true,
      sourceVersion: true,
      businessKey: true,
      state: true,
    },
  });
  const byKey = new Map(data.map(item => [item.key, item]));
  if (
    prior.some(
      t =>
        t.sourceVersion === byKey.get(t.key)?.sourceVersion &&
        (t.receipt === 'unknown' ||
          (t.state === 'running' &&
            t.businessKey !== byKey.get(t.key)?.businessKey)),
    )
  )
    conflict();
  const duplicates = prior.filter(
    t => t.businessKey === byKey.get(t.key)?.businessKey,
  );
  if (duplicates.length === data.length) {
    if (
      triggerMode !== 'automatic' &&
      duplicates.some(t => t.operator !== operator)
    )
      conflict();
    return duplicates[0].batch;
  }
  const count = await db.translationTask.createMany({
    data,
    skipDuplicates: true,
  });
  await audit(db, operator, `translation.${locale}.start`, batch, count.count);
  return batch;
}
// The transactional outbox and tasks advance together, even if the worker is killed.
export async function expandIntents() {
  if (process.env.YOYO_TRANSLATION_AUTOMATIC === 'off') return;
  const pending = await prisma.translationIntent.findMany({
    where: { completedAt: null, retryAt: { lte: new Date() } },
    select: { id: true },
    orderBy: [{ retryAt: 'asc' }, { id: 'asc' }],
    take: 10,
  });
  for (const { id } of pending) {
    try {
      await prisma.$transaction(async db => {
        const locked = await db.translationIntent.updateMany({
          where: { id, completedAt: null, retryAt: { lte: new Date() } },
          data: { completedAt: new Date() },
        });
        if (!locked.count) return;
        const { operator, locale, productId, source, changes } =
          await db.translationIntent.findUniqueOrThrow({ where: { id } });
        if (
          !(await automaticTargets(db)).some(
            t => t.locale === locale && t.source === source,
          )
        )
          return;
        const snapshot = await inventory(db, locale, preparation(productId));
        const hashes = changes as Record<string, string>;
        const fields = snapshot.rows.filter(
          row => hashes[row.key] === row.sourceVersion && prepareCopy(row),
        );
        if (fields.length)
          await enqueue(
            db,
            operator,
            id,
            locale,
            fields,
            productId,
            'automatic',
            snapshot,
          );
      }, serial);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2034')
        continue;
      await prisma.translationIntent.updateMany({
        where: { id, completedAt: null },
        data: {
          failures: { increment: 1 },
          retryAt: new Date(Date.now() + 60000),
        },
      });
    }
  }
}
async function current(db: Prisma.TransactionClient, task: TranslationTask) {
  const actor = await db.user.findUnique({
    where: { id: task.operator },
    select: { role: true },
  });
  if (!isAdmin(actor?.role)) return null;
  if (
    task.triggerMode === 'automatic' &&
    !(await automaticTargets(db)).some(t => t.locale === task.locale)
  )
    return null;
  const [kind, id] = task.resource.split(':');
  const query: Scan | undefined = kind === 'notice'
    ? { kind: 'notice', scope: 'published', id: 'global', limit: 1 }
    : /^(promotion|mail):/.test(task.resource)
    ? { kind: 'marketing', scope: 'published', id, limit: 1 }
    : serviceKind.test(task.resource)
      ? { kind: 'service', scope: 'published', id: 'global', limit: 1 }
      : merchandisingKind.test(task.resource) || kind === 'settings'
        ? {
            kind: 'merch',
            scope: 'published',
            id: kind === 'hero' || kind === 'release' ? id : 'global',
            limit: 1,
          }
        : kind === 'prompt' || kind === 'search'
          ? { kind: 'search', scope: 'published', id: 'global', limit: 1 }
          : task.triggerMode === 'backfill'
            ? {
                kind: task.productId ? 'product' : 'category',
                id: task.productId ?? id,
                scope: 'published',
                limit: 1,
              }
            : task.productId
              ? preparation(task.productId)
              : kind === 'category' || kind === 'product'
                ? { kind, id, scope: 'published' as const, limit: 1 }
                : undefined;
  const snapshot = await inventory(db, task.locale as Locale, query).catch(
    e => {
      if (e instanceof Error && e.message === 'LANGUAGE') return null;
      throw e;
    },
  );
  const row = snapshot?.rows.find(r => r.key === task.key);
  return row &&
    row.revision === task.revision &&
    row.sourceVersion === task.sourceVersion &&
    (task.productId || task.triggerMode === 'backfill'
      ? prepareCopy(row, task.triggerMode === 'retranslate')
      : allowedDraft(row))
    ? row
    : null;
}
export async function canReuse(
  db: Prisma.TransactionClient,
  task: TranslationTask,
) {
  const row = await current(db, task);
  if (!row) return true; // stale rows are rejected before any IO
  try {
    return !!(await plan(db, row)).match;
  } catch {
    return false;
  }
}
async function generate(task: TranslationTask) {
  const usage: {
    provider?: string;
    usageUnits?: number;
    receipt?: string;
    serviceRevision?: number;
  } = {};
  try {
    const row = await prisma.$transaction(db => current(db, task), {
      isolationLevel: 'RepeatableRead',
    });
    if (!row) return { error: 'STALE' };
    const { mask, key, match, reason } = await plan(prisma, row);
    let draft = match?.text;
    if (!draft) {
      const kind = row.resource.split(':')[0],
        scope = serviceScope(kind);
      const service = await prisma.translationService.findUnique({
        where: { locale_scope: { locale: row.locale, scope } },
      });
      if ((service?.revision ?? 0) !== task.strategyRevision)
        return { error: 'STALE' };
      if (serviceKind.test(row.resource) && sensitive(row.original))
        return { error: 'INPUT' };
      if (!service && isolated()) {
        usage.provider = 'fixture';
        draft = mask.restore(await translate(mask.text, row.locale));
      } else {
        const provider = choose(service?.mode ?? 'manual', kind, row.field);
        if (!provider || !service || !endpoints()[provider])
          return { error: 'DISABLED' };
        if (!row.sourceLocale || sensitive(row.original))
          return { error: 'INPUT' };
        usage.serviceRevision = service.revision;
        usage.provider = provider;
        // Mark the send boundary before IO. A crash after this point needs reconciliation.
        const sent = await prisma.$transaction(async db => {
          const active = await db.translationTask.updateMany({
            where: {
              batch: task.batch,
              key: task.key,
              lease: task.lease,
              OR: [{ receipt: null }, { receipt: 'rejected' }],
              state: 'running',
              expires: { gt: new Date() },
            },
            data: { receipt: 'unknown', provider },
          });
          if (!active.count) return false;
          if (!task.businessKey || !mask.text.length || mask.text.length > 8000)
            throw Error('INPUT');
          await markSent(db, task.lease!);
          return true;
        });
        if (!sent) return { error: 'LEASE_LOST' };
        const result = await deliver(provider, {
          source: row.sourceLocale,
          target: row.locale,
          context: kind + '.' + row.field,
          rows: [{ id: task.key, text: mask.text }],
        });
        usage.usageUnits = result.units;
        usage.receipt = 'accepted';
        draft = mask.restore(result.rows[0].text);
      }
    }
    if (
      draft.length >
      (row.field === 'description' || row.field === 'body'
        ? 50000
        : row.catalog
          ? 500
          : 1000)
    )
      return { error: 'FORMAT', usage };
    return { usage, draft, preparationKey: key, decisionId: match?.id, reason };
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError')
      return { error: 'TIMEOUT', usage };
    const error =
      e instanceof Error &&
      /^(RATE_LIMIT$|FORMAT$|CONFLICT:|UNKNOWN$|DENIED$|INPUT$|DISABLED$)/.test(
        e.message,
      )
        ? e.message
        : 'UNAVAILABLE';
    if (usage.provider && usage.provider !== 'fixture' && !usage.receipt)
      usage.receipt =
        error === 'UNKNOWN' || error === 'FORMAT' ? 'unknown' : 'rejected';
    return { error, usage };
  }
}
// Prisma exposes a PostgreSQL serialization conflict from raw audit SQL as P2010.
function isWriteConflict(e: unknown) {
  if (!(e instanceof Error) || !('code' in e)) return false;
  return (
    e.code === 'P2034' ||
    (e.code === 'P2010' &&
      'meta' in e &&
      (e.meta as { code?: string } | null)?.code === '40001')
  );
}
export async function executeDraft(task: TranslationTask) {
  const { batch, key, operator } = task;
  const where = { batch_key: { batch, key } };
  if (!task.lease || task.state !== 'running') return;
  const result = await generate(task);
  if (result.error === 'LEASE_LOST') return;
  // Retry the database commit only; never repeat the outbound operation.
  for (let retry = 0; ; retry++) {
    try {
      return await persist();
    } catch (e) {
      if (retry >= 4 || !isWriteConflict(e)) throw e;
      await new Promise(resolve => setTimeout(resolve, 10 * 2 ** retry));
    }
  }
  function persist() {
    return prisma.$transaction(async db => {
      await settle(
        db,
        task.lease!,
        result.usage?.receipt,
        result.usage?.usageUnits,
      );
      const active = await db.translationTask.findUnique({ where });
      if (
        !active ||
        active.lease !== task.lease ||
        active.state !== 'running' ||
        !active.expires ||
        active.expires <= new Date()
      )
        return;
      const row = await current(db, task);
      let error = row ? result.error : 'STALE';
      if (row && result.draft) {
        try {
          if (result.usage?.serviceRevision) {
            const scope = serviceScope(row.resource.split(':')[0]);
            const settings = await db.translationService.findUnique({
              where: { locale_scope: { locale: task.locale, scope } },
            });
            if (settings?.revision !== result.usage.serviceRevision)
              error = 'STALE';
          }
          const currentInput = result.decisionId
            ? await plan(db, row)
            : await policy(db, row);
          if (
            currentInput.key !== result.preparationKey ||
            ('match' in currentInput &&
              (currentInput.match as { id: number } | null)?.id !==
                result.decisionId)
          )
            error = 'STALE';
        } catch (e) {
          if (e instanceof Error && /^(FORMAT|CONFLICT:)/.test(e.message))
            error = 'STALE';
          else throw e;
        }
      }
      if (row && result.draft && !error) {
        const { resource, field, locale, sourceVersion, liveVersion } = row;
        const id = { resource, field, locale };
        const data = {
          sourceVersion,
          liveVersion,
          operator,
          draft: result.draft,
          state: 'pending',
          origin: result.decisionId ? 'memory' : 'machine',
          preparationKey: result.preparationKey,
          locked: row.locked,
        };
        await db.translationWork.upsert({
          where: { resource_field_locale: id },
          create: { ...id, ...data },
          update: { ...data, revision: { increment: 1 } },
        });
        // Only an explicitly enabled, missing alt on an already public image can pass.
        if (
          task.triggerMode !== 'backfill' &&
          automaticAlt(row, process.env.YOYO_AUTO_RELEASE_IMAGE_ALT)
        ) {
          const live = (await inventory(db, locale)).rows.find(
            r => r.key === key,
          );
          if (
            live &&
            live.sourceVersion === sourceVersion &&
            !live.stale &&
            live.review === 'pending' &&
            automaticAlt(live, process.env.YOYO_AUTO_RELEASE_IMAGE_ALT)
          ) {
            await recordDecision(db, live, operator, 'approve', result.draft);
            const decision = await publishTranslation(
              db,
              live,
              operator,
              result.draft,
            );
            await audit(
              db,
              operator,
              'translation.auto.image-alt',
              key,
              decision.id,
              'SUCCEEDED',
              'IMAGE_ALT_OPT_IN',
            );
            await db.translationRefresh.create({
              data: {
                id: version(['alt', decision.id]),
                locale,
                resources: [resource],
              },
            });
          }
        }
      }
      const retry =
        error === 'RATE_LIMIT' &&
        result.usage?.receipt === 'rejected' &&
        task.attempts < 3;
      const confirmed = await db.translationTask.updateMany({
        where: {
          batch,
          key,
          state: 'running',
          lease: task.lease,
          expires: { gt: new Date() },
        },
        data: {
          lease: null,
          expires: null,
          nextAttempt: retry
            ? new Date(Date.now() + 1000 * 2 ** task.attempts)
            : undefined,
          state: retry ? 'queued' : error ? 'failed' : 'done',
          error: error ?? null,
          matchReason: error ?? result.reason,
          provider: result.usage?.provider ?? null,
          usageUnits: result.usage?.usageUnits ?? null,
          receipt: result.usage?.receipt ?? null,
          decisionId: error ? null : result.decisionId,
        },
      });
      if (!confirmed.count) conflict();
      await audit(
        db,
        operator,
        'translation.result',
        key,
        task.attempts,
        error ? 'FAILED' : 'SUCCEEDED',
        error,
      );
    }, serial);
  }
}
