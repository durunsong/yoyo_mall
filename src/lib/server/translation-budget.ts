import type { Prisma, TranslationUsage } from '@prisma/client';
import { isolated } from './translation-providers';

type Db = Prisma.TransactionClient;
export function periods(now: Date) {
  const day = new Date(now);
  day.setUTCHours(0, 0, 0, 0);
  const month = new Date(day);
  month.setUTCDate(1);
  return { day, month };
}
// Only configure a bound guaranteed by BOTH gateways, in the same normalized units.
export function ceiling() {
  if (isolated()) return 100;
  const units = Number(process.env.YOYO_TRANSLATION_VERIFIED_MAX_UNITS);
  return Number.isSafeInteger(units) && units > 0 && units <= 10000000
    ? units
    : null;
}
export async function totals(db: Db, now: Date) {
  const { day, month } = periods(now);
  const rows = await db.$queryRaw<
    { daily: bigint; monthly: bigint; actual: bigint; pending: bigint }[]
  >`
 SELECT COALESCE(SUM(COALESCE(actual,reserved)) FILTER(WHERE period>=${day}),0) daily,
 COALESCE(SUM(COALESCE(actual,reserved)),0) monthly,COALESCE(SUM(actual),0) actual,
 COALESCE(SUM(reserved) FILTER(WHERE actual IS NULL),0) pending
 FROM translation_usage WHERE period>=${month} AND (state!='reserved' OR expires>${now})`;
  const { daily, monthly, actual, pending } = rows[0];
  return {
    daily: Number(daily),
    monthly: Number(monthly),
    actual: Number(actual),
    pending: Number(pending),
  };
}
// Caller holds the same short transaction lock as claim(), including trials and edits.
export async function reserve(
  db: Db,
  task: Pick<
    TranslationUsage,
    'batch' | 'key' | 'resource' | 'locale' | 'lane'
  >,
  id: string,
  now: Date,
  expires: Date,
) {
  const budget = await db.translationBudget.findUnique({
    where: { id: 'global' },
  });
  const reserved = ceiling();
  if (!budget || !reserved) return 'BUDGET';
  if (
    await db.translationUsage.findFirst({
      where: { state: 'overrun' },
      select: { id: true },
    })
  )
    return 'BUDGET';
  const used = await totals(db, now);
  if (
    used.daily + reserved > budget.daily ||
    used.monthly + reserved > budget.monthly
  )
    return 'BUDGET';
  if (
    (await db.translationUsage.count({
      where: { state: { in: ['reserved', 'sent'] }, expires: { gt: now } },
    })) >= budget.concurrency
  )
    return 'BUSY';
  const { batch, key, resource, locale, lane } = task;
  await db.translationUsage.create({
    data: {
      id,
      batch,
      key,
      resource,
      locale,
      lane,
      reserved,
      period: now,
      expires,
      state: 'reserved',
    },
  });
  return null;
}
export async function markSent(db: Db, id: string, now = new Date()) {
  const bound = ceiling();
  if (!bound) throw Error('BUDGET');
  const sent = await db.translationUsage.updateMany({
    where: {
      id,
      state: 'reserved',
      reserved: { gte: bound },
      expires: { gt: now },
    },
    data: { state: 'sent' },
  });
  if (!sent.count) throw Error('BUDGET');
}
export function settlement(receipt?: string, units?: number) {
  if (receipt === 'accepted' && units !== undefined)
    return { state: 'settled', actual: units };
  if (receipt === 'unknown' || receipt === 'accepted')
    return { state: 'unknown', actual: null };
  return { state: 'released', actual: 0 };
}
export async function settle(
  db: Db,
  id: string,
  receipt?: string,
  units?: number,
) {
  const data = settlement(receipt, units);
  if (data.state === 'settled' && units !== undefined) {
    const exceeded = await db.translationUsage.updateMany({
      where: {
        id,
        state: { in: ['sent', 'unknown'] },
        reserved: { lt: units },
      },
      data: { state: 'overrun', actual: units },
    });
    if (exceeded?.count) return;
  }
  // A late verified receipt may resolve an unknown, but not overwrite a terminal entry.
  await db.translationUsage.updateMany({
    where: {
      id,
      state: {
        in:
          data.state === 'settled' ? ['sent', 'unknown'] : ['reserved', 'sent'],
      },
    },
    data,
  });
}
