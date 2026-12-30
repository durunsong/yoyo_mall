import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  paymentPrecision,
  SUPPORTED_CURRENCIES,
} from '@/lib/payments/stripe-transition';
import type { CommerceReport } from './commerce-report';
const zones = new Set(['UTC', ...Intl.supportedValuesOf('timeZone')]);
export const reportingOptions = z.object({
  timeZone: z.string().refine(v => zones.has(v)),
  target: z.string().refine(v => Object.hasOwn(SUPPORTED_CURRENCIES, v)),
});
type Options = z.infer<typeof reportingOptions>;
type Entry = CommerceReport['groups'][number]['entries'][number];
type Line = Entry & {
  version: string | null;
  rate: string | null;
  source: string | null;
  converted: number | null;
};
type Group = {
  market: string | null;
  country: string | null;
  day: string;
  currency: string;
  precision: number;
  received: number;
  refunded: number;
  net: number;
  uncoveredReceived: number;
  uncoveredRefunded: number;
  coveredNet: number | null;
  entries: Line[];
};
function safe(n: number) {
  if (!Number.isSafeInteger(n)) throw Error('Unsafe report amount');
  return n;
}
// Convert positive event magnitudes first, then subtract refunds. Rate is decimal(24,12).
export function convertedMinor(
  amount: number,
  rate: string,
  base: string,
  target: string,
) {
  const [whole, fraction = ''] = rate.split('.');
  const units = BigInt(whole + fraction.padEnd(12, '0'));
  const divisor = BigInt(10) ** BigInt(12 + paymentPrecision(base));
  const numerator =
    BigInt(safe(amount)) *
    units *
    BigInt(10) ** BigInt(paymentPrecision(target));
  return safe(Number((numerator + divisor / BigInt(2)) / divisor));
}
export async function projectCurrency(
  report: Pick<CommerceReport, 'groups' | 'from' | 'to'>,
  { timeZone, target }: Options,
) {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dayOf = (time: string) => formatter.format(new Date(time));
  const rows = await prisma.reportingRate.findMany({
    where: {
      timeZone,
      target,
      day: { gte: dayOf(report.from), lte: dayOf(report.to) },
    },
  });
  const rates = new Map(rows.map(r => [r.day + ':' + r.base, r]));
  const grouped = new Map<string, Group>();
  let covered = 0,
    total = 0,
    net = 0;
  for (const { currency, entries } of report.groups) {
    for (const entry of entries) {
      const day = dayOf(entry.time);
      const { market, country } = entry;
      const key = JSON.stringify([day, market, currency]);
      const group: Group = grouped.get(key) ?? {
        day,
        market,
        country,
        currency,
        precision: paymentPrecision(currency),
        received: 0,
        refunded: 0,
        net: 0,
        uncoveredReceived: 0,
        uncoveredRefunded: 0,
        coveredNet: null,
        entries: [],
      };
      const row = rates.get(day + ':' + currency);
      const same = currency === target;
      const rate = same ? '1' : (row?.rate.toFixed() ?? null);
      const converted = rate
        ? convertedMinor(entry.amount, rate, currency, target)
        : null;
      const payment = entry.type === 'payment';
      total++;
      group[payment ? 'received' : 'refunded'] += entry.amount;
      group.net = group.received - group.refunded;
      if (converted === null)
        group[payment ? 'uncoveredReceived' : 'uncoveredRefunded'] +=
          entry.amount;
      else {
        covered++;
        const delta = payment ? converted : -converted;
        group.coveredNet = safe((group.coveredNet ?? 0) + delta);
        net = safe(net + delta);
      }
      group.entries.push({
        ...entry,
        converted,
        rate,
        source: same ? 'IDENTITY' : (row?.source ?? null),
        version: same ? 'IDENTITY' : (row?.id ?? null),
      });
      grouped.set(key, group);
    }
  }
  return {
    from: report.from,
    to: report.to,
    timeZone,
    target,
    precision: paymentPrecision(target),
    rounding: 'HALF_UP_PER_EVENT',
    unit: 'MINOR',
    covered,
    total,
    net: covered ? net : null,
    groups: [...grouped.values()].sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        String(a.market).localeCompare(String(b.market)) ||
        a.currency.localeCompare(b.currency),
    ),
  };
}
