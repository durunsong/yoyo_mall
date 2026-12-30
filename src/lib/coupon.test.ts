/** @jest-environment node */
import { Prisma } from '@prisma/client';
import { validateCouponAndCalculateDiscount as validate } from './coupon';
const now = new Date('2026-12-01T00:00:00Z');
const copy = { title: 'sale', tag: 'tag', description: 'discount' };
const row = {
  code: 'SALE',
  marketId: 'us',
  currency: 'USD',
  isActive: true,
  startsAt: now,
  expiresAt: new Date(+now + 1000),
  type: 'PERCENTAGE',
  value: new Prisma.Decimal(10),
  minimumAmount: new Prisma.Decimal(30),
  usageCount: 0,
  usageLimit: 1,
  _count: { redemptions: 0 },
  promotion: { products: ['a'], 'zh-CN': copy, 'en-US': copy },
};
const query = {
  code: 'SALE',
  market: { id: 'us', currency: 'USD' },
  currency: 'USD',
  subtotal: 130,
  shippingAmount: 1,
  originalCurrency: true,
  lines: [
    { productId: 'a', lineTotal: 30 },
    { productId: 'b', lineTotal: 100 },
  ],
};
const check = (args = {}, changes = {}) =>
  validate({ ...query, ...args }, {
    coupon: { findFirst: async () => ({ ...row, ...changes }) },
  } as unknown as Prisma.TransactionClient);
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(now);
});
afterEach(() => {
  jest.useRealTimers();
});
test('only target lines count for threshold and percentage; legacy remains basket-wide', async () => {
  await expect(check()).resolves.toMatchObject({ discountAmount: 3 });
  await expect(
    check({ lines: [{ productId: 'a', lineTotal: 29.99 }] }),
  ).rejects.toMatchObject({ code: 'COUPON_MIN_AMOUNT' });
  await expect(check({ lines: [] })).rejects.toMatchObject({
    code: 'COUPON_SCOPE',
  });
  await expect(check({}, { promotion: null })).resolves.toMatchObject({
    discountAmount: 13,
  });
});
test('promotion ends exclusively, only in one market/currency, preview counts held seats', async () => {
  await expect(
    check({ market: { id: 'ca', currency: 'USD' } }),
  ).rejects.toMatchObject({ code: 'COUPON_SCOPE' });
  await expect(check({ currency: 'EUR' })).rejects.toMatchObject({
    code: 'COUPON_SCOPE',
  });
  await expect(check({}, { _count: { redemptions: 1 } })).rejects.toMatchObject(
    { code: 'COUPON_LIMIT_REACHED' },
  );
  jest.setSystemTime(row.expiresAt);
  await expect(check()).rejects.toMatchObject({ code: 'INVALID_COUPON' });
});
test('fixed discounts cannot spill to other products, free shipping uses the quoted fee, fractional yen fail closed', async () => {
  await expect(
    check({}, { type: 'FIXED_AMOUNT', value: new Prisma.Decimal(80) }),
  ).resolves.toMatchObject({ discountAmount: 30 });
  await expect(check({}, { type: 'FREE_SHIPPING' })).resolves.toMatchObject({
    discountAmount: 1,
  });
  await expect(
    check(
      { currency: 'JPY', lines: [{ productId: 'a', lineTotal: 31 }] },
      { currency: 'JPY' },
    ),
  ).rejects.toMatchObject({ code: 'COUPON_SCOPE' });
  await expect(
    check({}, { startsAt: new Date(+now + 100) }),
  ).rejects.toMatchObject({ code: 'INVALID_COUPON' });
});
