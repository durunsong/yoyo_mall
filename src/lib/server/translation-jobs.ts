import { advanceBackfill } from './translation-backfill';
import { randomUUID } from 'node:crypto';
import { Prisma, type TranslationTask } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { audit } from './admin-audit';
import { reserve } from './translation-budget';
import { executeDraft, expandIntents, canReuse } from './translation-drafts';

const limit = 3;
export async function controlTasks(
  operator: string,
  batch: string,
  action: 'pause' | 'resume' | 'retry' | 'priority',
  key?: string,
) {
  await prisma.$transaction(async db => {
    const where = { operator, batch, businessKey: { not: null } };
    const changed =
      action === 'priority'
        ? await db.translationTask.updateMany({
            where: { ...where, state: 'queued' },
            data: { priority: 20 },
          })
        : action === 'retry'
          ? await db.translationTask.updateMany({
              where: {
                ...where,
                key,
                paused: false,
                state: 'failed',
                attempts: { lt: limit },
                OR: [
                  { receipt: 'rejected', error: 'RATE_LIMIT' },
                  {
                    provider: 'fixture',
                    error: {
                      in: ['FORMAT', 'RATE_LIMIT', 'TIMEOUT', 'UNAVAILABLE'],
                    },
                  },
                ],
              },
              data: { state: 'queued', error: null },
            })
          : await db.translationTask.updateMany({
              where: {
                ...where,
                state: { in: ['queued', 'running', 'failed'] },
              },
              data: { paused: action === 'pause' },
            });
    if (!changed.count) throw Object.assign(Error('STALE'), { status: 409 });
    await audit(db, operator, 'translation.' + action, batch, changed.count);
  });
}

// Serialize only the short global capacity decision. Never hold this lock across IO.
export async function claim(batch?: string) {
  return prisma.$transaction(async db => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(134,144)`;
    const now = new Date();
    await db.translationTask.updateMany({
      where: { state: 'running', expires: { lte: now }, receipt: 'unknown' },
      data: { state: 'failed', error: 'UNKNOWN', lease: null, expires: null },
    });
    await db.translationTask.updateMany({
      where: {
        state: 'running',
        expires: { lte: now },
        attempts: { gte: limit },
      },
      data: { state: 'failed', error: 'EXHAUSTED', lease: null, expires: null },
    });
    const [row] = await db.$queryRaw<TranslationTask[]>`
      SELECT j.* FROM translation_tasks j
      WHERE NOT j.paused AND j."businessKey" IS NOT NULL AND j.attempts < ${limit}
        AND j.receipt IS DISTINCT FROM 'unknown'
        AND ((j.state='queued' AND j."nextAttempt" <= ${now}) OR (j.state='running' AND j.expires <= ${now}))
        ${batch ? Prisma.sql`AND j.batch=${batch}` : Prisma.empty}
        AND (SELECT count(*) FROM translation_tasks active WHERE active.state='running' AND active.lane=j.lane AND active.expires>${now}) < 2
      ORDER BY j.priority DESC, j."nextAttempt", j.batch, j.key LIMIT 1 FOR UPDATE SKIP LOCKED`;
    if (!row) return null;
    const where = { batch_key: { batch: row.batch, key: row.key } };
    try {
      await audit(
        db,
        row.operator,
        'translation.generate',
        row.key,
        row.attempts + 1,
        'PENDING',
      );
    } catch (e) {
      if (!(e instanceof Error && 'status' in e && e.status === 403)) throw e;
      await db.translationTask.update({
        where,
        data: {
          state: 'failed',
          error: 'FORBIDDEN',
          lease: null,
          expires: null,
        },
      });
      return null;
    }
    const lease = randomUUID(),
      expires = new Date(now.getTime() + 30000);
    if (row.lane === 'fast' || row.lane === 'refine') {
      if (row.lease)
        await db.translationUsage.updateMany({
          where: { id: row.lease, state: 'reserved' },
          data: { state: 'released', actual: 0 },
        });
      const blocked = await reserve(db, row, lease, now, expires);
      if (blocked && !(await canReuse(db, row))) {
        if (blocked === 'BUDGET')
          await db.translationTask.update({
            where,
            data: {
              state: 'queued',
              lease: null,
              expires: null,
              paused: true,
              error: 'BUDGET',
            },
          });
        return null;
      }
    }
    return db.translationTask.update({
      where,
      data: {
        lease,
        expires,
        state: 'running',
        attempts: { increment: 1 },
        error: null,
      },
    });
  });
}
export async function drain(max = 10, batch?: string) {
  const deadline = Date.now() + 12000;
  if (!batch) {
    await expandIntents();
    await advanceBackfill();
  }
  let processed = 0;
  while (processed < max && Date.now() < deadline) {
    const task = await claim(batch);
    if (!task) break;
    await executeDraft(task);
    processed++;
  }
  return processed;
}
