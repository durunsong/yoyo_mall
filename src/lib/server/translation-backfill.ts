import { randomUUID } from 'node:crypto';
import type { Prisma, TranslationBackfill } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { isAdmin } from '../admin-access';
import { disposition, importRow, moduleKind } from '../i18n/backfill';
import { directory } from '../i18n/publication';
import { audit } from './admin-audit';
import { inventory } from './translation-inventory';
import { enqueue } from './translation-drafts';
import { validatedPolicy } from './translation-memory';
import { recordDecision } from './translation-publish';

type DB = Prisma.TransactionClient;
type Scope = Pick<TranslationBackfill, 'operator' | 'locale' | 'kind'>;
const serial = { isolationLevel: 'Serializable' as const, timeout: 15000 };
async function source(db: DB, locale: string) {
  const settings = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true },
  });
  return directory(settings?.languageDirectory).editable.find(
    e => e.code === locale,
  )?.source;
}
function stale(): never {
  throw Object.assign(Error('STALE'), { status: 409 });
}
export async function control(
  scope: Scope,
  action: 'estimate' | 'queue' | 'pause' | 'resume',
  revision: number,
) {
  return prisma.$transaction(async db => {
    const current = await db.translationBackfill.findUnique({
      where: { operator_locale_kind: scope },
    });
    const language = await source(db, scope.locale);
    if (!language || revision !== (current?.revision ?? 0)) stale();
    await audit(
      db,
      scope.operator,
      'translation.backfill.' + action,
      scope.locale + ':' + scope.kind,
      revision,
    );
    const increment = { revision: { increment: 1 } };
    if (action === 'pause' || action === 'resume') {
      if (
        !current ||
        current.phase !== 'running' ||
        current.source !== language ||
        current.paused === (action === 'pause')
      )
        stale();
      return db.translationBackfill.update({
        where: { id: current.id, revision },
        data: { paused: action === 'pause', ...increment },
      });
    }
    if (current?.phase === 'running' && current.source === language) stale();
    if (
      action === 'queue' &&
      (!current ||
        current.phase !== 'done' ||
        current.mode !== 'estimate' ||
        current.source !== language)
    )
      stale();
    const data = {
      source: language,
      mode: action,
      phase: 'running',
      paused: false,
      after: null,
      totals: {},
    };
    return current
      ? db.translationBackfill.update({
          where: { id: current.id, revision },
          data: { ...data, ...increment },
        })
      : db.translationBackfill.create({ data: { ...scope, ...data } });
  }, serial);
}
async function page(db: DB, scope: Scope, after?: string) {
  const kind = moduleKind.parse(scope.kind);
  const report = await inventory(db, scope.locale, {
    kind,
    scope: 'published',
    limit: 5,
    after,
  });
  if (!('scan' in report)) stale();
  const tasks = await db.translationTask.findMany({
    where: { locale: scope.locale, key: { in: report.rows.map(r => r.key) } },
    select: { key: true, state: true, sourceVersion: true, receipt: true },
    orderBy: { updatedAt: 'desc' },
  });
  const entries = report.rows.map(row => {
    const prior = tasks.filter(
      t => t.key === row.key && t.sourceVersion === row.sourceVersion,
    );
    const state = prior.some(t => t.receipt === 'unknown')
      ? 'failed'
      : (prior.find(t => ['queued', 'running'].includes(t.state))?.state ??
        prior[0]?.state);
    return { row, state: disposition(row, state) };
  });
  return { report, entries, kind, next: report.scan.next ?? null };
}
// One bounded page and its outbox commit together. A competing worker cannot move the cursor twice.
export async function advanceBackfill(scope?: Scope) {
  return prisma.$transaction(async db => {
    const job = await db.translationBackfill.findFirst({
      where: { ...scope, paused: false, phase: 'running' },
      orderBy: { updatedAt: 'asc' },
    });
    if (!job) return null;
    const { operator, locale, revision, id } = job;
    const actor = await db.user.findUnique({
      where: { id: operator },
      select: { role: true },
    });
    if (!isAdmin(actor?.role) || (await source(db, locale)) !== job.source)
      return db.translationBackfill.update({
        where: { id, revision },
        data: { phase: 'stale', revision: { increment: 1 } },
      });
    const { report, entries, next, kind } = await page(
      db,
      job,
      job.after ?? undefined,
    );
    const totals = { ...(job.totals as Record<string, number>) };
    for (const { row, state } of entries) {
      for (const key of [
        'total',
        job.mode === 'queue' && (state === 'missing' || state === 'stale')
          ? 'queued'
          : state,
        ...(!row.published ? ['fallback'] : []),
      ])
        totals[key] = (totals[key] ?? 0) + 1;
    }
    if (job.mode === 'queue') {
      for (const root of report.scan.roots) {
        const fields = entries
          .filter(
            ({ state, row }) =>
              row.owner === kind + ':' + root &&
              (state === 'missing' || state === 'stale'),
          )
          .map(({ row }) => row);
        if (fields.length)
          await enqueue(
            db,
            operator,
            randomUUID(),
            locale,
            fields,
            kind === 'product' ? root : undefined,
            'backfill',
            report,
          );
      }
    }
    return db.translationBackfill.update({
      where: { id, revision },
      data: {
        after: next,
        phase: next ? 'running' : 'done',
        totals,
        revision: { increment: 1 },
      },
    });
  }, serial);
}
export async function exportMissing(scope: Scope, after?: string) {
  return prisma.$transaction(
    async db => {
      const { entries, next, kind } = await page(db, scope, after);
      const rows = entries
        .filter(({ state }) => ['missing', 'stale', 'failed'].includes(state))
        .map(({ row }) => ({
          kind,
          id: row.owner!.split(':')[1],
          locale: scope.locale,
          key: row.key,
          revision: row.revision,
          sourceVersion: row.sourceVersion,
          original: row.original,
          text: '',
        }));
      return { rows, next };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}
export async function importCandidate(scope: Scope, input: unknown) {
  const parsed = importRow.safeParse(input);
  if (
    !parsed.success ||
    parsed.data.locale !== scope.locale ||
    parsed.data.kind !== scope.kind
  )
    return 'FORMAT';
  const { kind, id, locale, key, revision, sourceVersion, original, text } =
    parsed.data;
  const { operator } = scope;
  return prisma
    .$transaction(async db => {
      const { rows } = await inventory(db, locale, {
        scope: 'published',
        kind,
        id,
        limit: 1,
      });
      const row = rows.find(r => r.key === key);
      if (
        !row ||
        row.revision !== revision ||
        row.original !== original ||
        row.sourceVersion !== sourceVersion
      )
        return 'STALE';
      if (!['missing', 'stale'].includes(disposition(row))) return 'PROTECTED';
      if (row.field !== 'description' && text.length > 500) return 'FORMAT';
      await validatedPolicy(db, row, text);
      const ref = { resource: row.resource, field: row.field, locale };
      if (row.candidate) {
        const prior = await db.translationWork.findUniqueOrThrow({
          where: { resource_field_locale: ref },
        });
        await recordDecision(
          db,
          { ...row, sourceVersion: prior.sourceVersion },
          operator,
          'prior-draft',
          row.candidate,
        );
      }
      await recordDecision(
        db,
        { ...row, origin: 'manual' },
        operator,
        'draft',
        text,
      );
      const values = {
        operator,
        draft: text,
        origin: 'manual',
        state: 'draft',
        locked: true,
        sourceVersion,
        liveVersion: row.liveVersion,
        preparationKey: null,
      };
      await db.translationWork.upsert({
        where: { resource_field_locale: ref },
        create: { ...ref, ...values },
        update: { ...values, revision: { increment: 1 } },
      });
      await audit(db, operator, 'translation.backfill.import', key, revision);
      return 'OK';
    }, serial)
    .catch(e => {
      if (e.message === 'FORMAT') return 'FORMAT';
      if (['P2034', 'P2002', 'P2025'].includes(e.code)) return 'STALE';
      throw e;
    });
}
