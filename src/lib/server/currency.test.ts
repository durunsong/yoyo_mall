/** @jest-environment node */
import { Prisma } from '@prisma/client';
import { convertCurrencyAmount } from './currency';

jest.mock('server-only', () => ({}), { virtual: true });
jest.mock('@/lib/prisma', () => ({
  prisma: {
    currencyRate: { findUnique: jest.fn() },
    rateVersion: { findFirst: jest.fn() },
  },
}));
import { prisma } from '@/lib/prisma';
const rate = {
  id: 'r1',
  pair: 'CNY/USD',
  base: 'USD',
  target: 'CNY',
  rate: new Prisma.Decimal('7.20'),
  source: 'manual',
  revision: 1,
  startsAt: new Date('2020-01-01'),
  endsAt: new Date('2100-01-01'),
  adjustment: new Prisma.Decimal(0),
  precision: 2,
  rounding: 'HALF_UP',
  ending: null,
  reversible: true,
};
const version = prisma.rateVersion.findFirst as jest.Mock;
function policy(row: unknown) {
  version
    .mockReset()
    .mockImplementation(({ where }) => (where.base ? null : row));
}
beforeEach(() => {
  (prisma.currencyRate.findUnique as jest.Mock).mockResolvedValue({
    rate: 7.2,
  });
  policy(rate);
});
test('exact USD 100 → CNY 720.00 and approved inverse carry the same reference', async () => {
  expect(await convertCurrencyAmount(100, 'USD', 'CNY')).toMatchObject({
    amount: '720.00',
    versionId: 'r1',
    direction: 'direct',
  });
  expect(await convertCurrencyAmount(720, 'CNY', 'USD')).toMatchObject({
    amount: '100.00',
    versionId: 'r1',
    direction: 'inverse',
  });
});
test('identity never looks up a rate; JPY rounds once at checkout scale', async () => {
  version.mockClear();
  expect(await convertCurrencyAmount(10, 'USD', 'USD')).toMatchObject({
    amount: '10.00',
    direction: 'identity',
  });
  expect(version).not.toHaveBeenCalled();
  policy({
    ...rate,
    pair: 'JPY/USD',
    target: 'JPY',
    precision: 0,
    rate: new Prisma.Decimal('150.5'),
  });
  expect(await convertCurrencyAmount(1, 'USD', 'JPY')).toMatchObject({
    amount: '151',
  });
  policy({
    ...rate,
    pair: 'JPY/USD',
    target: 'JPY',
    precision: 0,
    ending: '99',
  });
  expect(await convertCurrencyAmount(1, 'USD', 'JPY')).toHaveProperty('error');
});
test.each([
  null,
  { ...rate, rate: new Prisma.Decimal(0) },
  { ...rate, rate: new Prisma.Decimal(-1) },
  { ...rate, endsAt: new Date(0) },
  { ...rate, base: 'CNY', target: 'USD', reversible: false },
])(
  'no fallback to stale legacy rates, invalid or unapproved conversions %#',
  async row => {
    policy(row);
    expect(await convertCurrencyAmount(100, 'USD', 'CNY')).toHaveProperty(
      'error',
    );
  },
);
test('apply exchange, adjustment, rounding and only then advance to the selected ending', async () => {
  policy({
    ...rate,
    adjustment: new Prisma.Decimal('10'),
    ending: '49',
    reversible: false,
  });
  expect(await convertCurrencyAmount(1, 'USD', 'CNY')).toMatchObject({
    amount: '8.49',
  });
});

test('a conflicting active direction fails closed even if a later import bypassed the editor', async () => {
  version
    .mockResolvedValueOnce(rate)
    .mockResolvedValueOnce({ ...rate, id: 'v2', base: 'CNY', target: 'USD' });
  expect(await convertCurrencyAmount('1', 'USD', 'CNY')).toMatchObject({
    error: 'DIRECTION_CONFLICT',
  });
});
test('an effective policy without provenance cannot authorize a trade', async () => {
  version.mockReset().mockResolvedValue({ ...rate, source: ' ' });
  expect(await convertCurrencyAmount('1', 'USD', 'CNY')).toHaveProperty(
    'error',
  );
});
