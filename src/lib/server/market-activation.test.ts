/** @jest-environment node */
import { Prisma } from '@prisma/client';
import { PUT } from '@/app/api/admin/sales-markets/route';
jest.mock('@/lib/auth', () => ({ auth: async () => null }));
jest.mock('@/lib/authz', () => ({
  requireAdmin: async () => ({ user: { id: 'admin' } }),
}));
jest.mock('@/lib/prisma', () => ({ prisma: { $transaction: jest.fn() } }));
import { prisma } from '@/lib/prisma';
test('direct publish cannot bypass an activation preview even for a valid trading route', async () => {
  const zero = new Prisma.Decimal(0);
  const saved = {
    languages: ['en-US'],
    currencies: ['USD'],
    preferred: 'USD',
    restrictedCategories: [],
    restrictedProducts: [],
  };
  const market = {
    id: 'us',
    currency: 'USD',
    salesDraft: saved,
    salesRevision: 2,
    taxRate: zero,
    dutyRate: zero,
    insuranceRate: zero,
    quoteTtlSeconds: 300,
    shippingZones: [{ enabled: true, baseFee: zero }],
  };
  const update = jest.fn(async () => ({
    ...market,
    ...saved,
    allowedCurrencies: ['USD'],
  }));
  (prisma.$transaction as jest.Mock).mockImplementationOnce(fn =>
    fn({
      marketConfig: { findUnique: async () => market, update },
      systemSettings: { findUnique: async () => null },
      marketChange: { create: async () => ({ id: 'change' }) },
      adminAudit: { create: jest.fn() },
    }),
  );
  const result = await PUT(
    new Request('http://localhost/api/admin/sales-markets', {
      method: 'PUT',
      body: JSON.stringify({ id: 'us', action: 'publish', revision: 2 }),
    }),
  );
  expect(update).not.toHaveBeenCalled();
  expect(result.status).toBe(400);
});
