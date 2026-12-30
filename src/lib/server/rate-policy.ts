import { Prisma } from '@prisma/client';
import {
  isCheckoutAmount,
  paymentPrecision,
  SUPPORTED_CURRENCIES,
} from '@/lib/payments/stripe-transition';

export const ratePair = (base: string, target: string) =>
  [base, target].sort().join('/');
const Decimal = Prisma.Decimal.clone({ precision: 64 });
const modes = {
  HALF_UP: Decimal.ROUND_HALF_UP,
  DOWN: Decimal.ROUND_DOWN,
  UP: Decimal.ROUND_UP,
};

// A reverse conversion needs its own target scale. Never apply a forward
// merchandising suffix or markup to an inverse price without a separate policy.
export function validPolicy(row: {
  source: string;
  target: string;
  precision: number;
  rounding: string;
  ending: string | null;
  reversible: boolean;
  adjustment: Prisma.Decimal;
  rate: Prisma.Decimal;
}) {
  return (
    !!row.source.trim() &&
    row.rate.isFinite() &&
    row.rate.gt(0) &&
    row.adjustment.isFinite() &&
    row.adjustment.gt(-100) &&
    row.precision === paymentPrecision(row.target) &&
    Object.hasOwn(modes, row.rounding) &&
    (row.ending === null ||
      (row.precision === 2 && /^\d{2}$/.test(row.ending))) &&
    (!row.reversible || (row.ending === null && row.adjustment.isZero()))
  );
}

async function activePolicy(
  db: Prisma.TransactionClient,
  pair: string,
  at: Date,
) {
  // Look at expiry *after* selecting the last effective revision: an expired
  // replacement must not silently reactivate a previous rate.
  const row = await db.rateVersion.findFirst({
    where: { pair, startsAt: { lte: at } },
    orderBy: { revision: 'desc' },
  });
  if (!row || row.startsAt > at) return { error: 'NO_RATE' } as const;
  if (row.endsAt <= at) return { error: 'EXPIRED' } as const;
  if (!validPolicy(row)) return { error: 'INVALID_POLICY' } as const;
  const conflict = await db.rateVersion.findFirst({
    where: {
      pair,
      base: row.target,
      startsAt: { lte: at },
      endsAt: { gt: at },
    },
    select: { id: true },
  });
  if (conflict) return { error: 'DIRECTION_CONFLICT' } as const;
  return { row } as const;
}

// A request or order transaction uses a single effective instant and one read per pair.
export function createConverter(db: Prisma.TransactionClient, at = new Date()) {
  const policies = new Map<string, ReturnType<typeof activePolicy>>();
  return async (
    value: string | number,
    baseCurrency: string,
    targetCurrency: string,
  ) => {
    const base = baseCurrency.toUpperCase(),
      target = targetCurrency.toUpperCase();
    if (![base, target].every(c => Object.hasOwn(SUPPORTED_CURRENCIES, c)))
      return { error: 'UNSUPPORTED_CURRENCY' } as const;
    if (
      !/^\d{1,8}(?:\.\d{1,2})?$/.test(String(value)) ||
      !isCheckoutAmount(Number(value), base)
    )
      return { error: 'INVALID_AMOUNT' } as const;
    const amount = new Decimal(value);
    const precision = paymentPrecision(target);
    if (base === target)
      return {
        amount: amount.toFixed(precision),
        target,
        precision,
        direction: 'identity',
        versionId: null,
      } as const;
    const pair = ratePair(base, target);
    const pending = policies.get(pair) ?? activePolicy(db, pair, at);
    policies.set(pair, pending);
    const policy = await pending;
    if (!policy.row) return policy;
    const { row } = policy;
    const direct = row.base === base && row.target === target;
    if (
      !direct &&
      !(row.reversible && row.target === base && row.base === target)
    )
      return { error: 'DIRECTION_NOT_APPROVED' } as const;
    const converted = direct ? amount.times(row.rate) : amount.div(row.rate);
    const adjusted = converted
      .times(new Decimal(100).plus(row.adjustment))
      .div(100);
    let result = adjusted.toDecimalPlaces(
      precision,
      modes[row.rounding as keyof typeof modes],
    );
    if (row.ending !== null && amount.gt(0)) {
      const candidate = result.floor().plus(new Decimal(row.ending).div(100));
      result = candidate.lt(result) ? candidate.plus(1) : candidate;
    }
    if (
      result.gt('99999999.99') ||
      (amount.gt(0) && result.isZero()) ||
      !isCheckoutAmount(result.toNumber(), target)
    )
      return { error: 'INVALID_AMOUNT' } as const;
    return {
      amount: result.toFixed(precision),
      target,
      precision,
      direction: direct ? 'direct' : 'inverse',
      versionId: row.id,
      revision: row.revision,
      base: row.base,
      quote: row.target,
      rate: row.rate.toFixed(),
      source: row.source,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      adjustment: row.adjustment.toFixed(),
      rounding: row.rounding,
      ending: row.ending,
    } as const;
  };
}
