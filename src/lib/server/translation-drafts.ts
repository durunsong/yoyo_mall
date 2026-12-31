import { isAdmin } from '../admin-access';
import { z } from 'zod';
import type { Prisma, TranslationTask } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { plan, policy } from './translation-memory';
import { allowedDraft } from '../i18n/draft-protection';
import type { Locale } from '../i18n/locale';
import { inventory } from './translation-inventory';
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
export async function startDrafts(
  operator: string,
  batch: string,
  locale: Locale,
  fields: { key: string; revision: string }[],
) {
  if (new Set(fields.map(f => f.key)).size !== fields.length) conflict();
  await prisma.$transaction(async db => {
    const existing = await db.translationTask.findMany({ where: { batch } });
    if (existing.length) {
      if (
        existing.length !== fields.length ||
        !existing.every(
          t =>
            t.operator === operator &&
            t.locale === locale &&
            fields.some(f => f.key === t.key && f.revision === t.revision),
        )
      )
        conflict();
      return;
    }
    const { rows } = await inventory(db, locale);
    const data = fields.map(({ key, revision }) => {
      const row = rows.find(r => r.key === key);
      if (!row || row.revision !== revision || !allowedDraft(row)) conflict();
      const { field, resource, sourceVersion } = row;
      return {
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
    const uncertain = await db.translationTask.findFirst({
      where: {
        receipt: 'unknown',
        OR: data.map(({ key, sourceVersion }) => ({ key, sourceVersion })),
      },
      select: { key: true },
    });
    if (uncertain) conflict();
    await db.translationTask.createMany({ data });
    await audit(
      db,
      operator,
      `translation.${locale}.start`,
      batch,
      data.length,
    );
  }, serial);
}
async function current(db: Prisma.TransactionClient, task: TranslationTask) {
  const actor = await db.user.findUnique({
    where: { id: task.operator },
    select: { role: true },
  });
  if (!isAdmin(actor?.role)) return null;
  const row = (await inventory(db, task.locale as Locale)).rows.find(
    r => r.key === task.key,
  );
  return row &&
    row.revision === task.revision &&
    row.sourceVersion === task.sourceVersion &&
    allowedDraft(row)
    ? row
    : null;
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
        const sent = await prisma.translationTask.updateMany({
          where: {
            batch: task.batch,
            key: task.key,
            attempts: task.attempts,
            state: 'running',
          },
          data: { receipt: 'unknown', provider },
        });
        if (!sent.count) return { error: 'STALE' };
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
      return { error: 'TIMEOUT' };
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
export async function runDraft(
  operator: string,
  batch: string,
  key: string,
  attempts: number,
) {
  const where = { batch_key: { batch, key } };
  const task = await prisma.$transaction(async db => {
    const t = await db.translationTask.findUnique({ where });
    if (!t || t.operator !== operator) conflict();
    if (
      t.attempts !== attempts ||
      t.state === 'done' ||
      t.error === 'STALE' ||
      t.receipt === 'unknown' ||
      (t.provider &&
        t.provider !== 'fixture' &&
        t.error &&
        t.error !== 'RATE_LIMIT') ||
      (t.state === 'running' && Date.now() - t.updatedAt.getTime() < 30000)
    )
      return null;
    await audit(
      db,
      operator,
      'translation.generate',
      key,
      attempts + 1,
      'PENDING',
    );
    return db.translationTask.update({
      where,
      data: { attempts: { increment: 1 }, state: 'running', error: null },
    });
  }, serial);
  if (!task) return;
  // No database locks held across a provider request. A recovered lease supersedes a late response.
  const result = await generate(task);
  await prisma.$transaction(async db => {
    const active = await db.translationTask.findUnique({ where });
    if (active?.attempts !== task.attempts || active.state !== 'running')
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
    }
    await db.translationTask.update({
      where,
      data: {
        state: error ? 'failed' : 'done',
        error: error ?? null,
        matchReason: error ?? result.reason,
        provider: result.usage?.provider ?? null,
        usageUnits: result.usage?.usageUnits ?? null,
        receipt: result.usage?.receipt ?? null,
        decisionId: error ? null : result.decisionId,
      },
    });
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
