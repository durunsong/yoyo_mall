/** @jest-environment node */
import { priceEdit } from './market-prices';
const valid = {
  productId: 'p',
  unit: 'product:p',
  currency: 'CNY',
  marketId: 'm',
  price: '699',
  comparePrice: '700',
  revision: 0,
  enabled: true,
};
test('prices must be positive in one supported denomination, with strict target scale', () => {
  expect(priceEdit.safeParse(valid).success).toBe(true);
  expect(
    priceEdit.safeParse({ ...valid, price: null, comparePrice: null }).success,
  ).toBe(true);
  for (const change of [
    { price: null },
    { price: '0' },
    { price: '-1' },
    { price: '1e2' },
    { price: '1.000' },
    { price: '100000000' },
    { price: '700' },
    { comparePrice: '690' },
    { currency: 'JPY', price: '600.5' },
    { compareCurrency: 'USD' },
    { currency: 'ZZZ' },
    { revision: -1 },
  ])
    expect(priceEdit.safeParse({ ...valid, ...change }).success).toBe(false);
});

jest.mock('@/lib/auth', () => ({
  auth: async () => ({ user: { id: 'buyer', role: 'CUSTOMER' } }),
}));
jest.mock('@/lib/prisma', () => ({
  prisma: { adminAudit: { create: jest.fn() } },
}));
test('customers cannot read admin rules or write even a valid price', async () => {
  const { GET, PUT } = await import('@/app/api/admin/market-prices/route');
  const url = 'http://localhost/api/admin/market-prices';
  expect((await GET(new Request(url))).status).toBe(403);
  expect(
    (
      await PUT(
        new Request(url, { method: 'PUT', body: JSON.stringify(valid) }),
      )
    ).status,
  ).toBe(403);
  const { prisma } = await import('@/lib/prisma');
  expect(prisma.adminAudit.create).toHaveBeenCalledWith({
    data: {
      operator: 'buyer',
      objectId: 'market-prices',
      action: 'market-prices',
      result: 'DENIED',
      reason: 'FORBIDDEN',
    },
  });
});
