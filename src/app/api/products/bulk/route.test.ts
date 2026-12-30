/** @jest-environment node */
import { NextRequest } from 'next/server';
import { POST } from './route';
const mockUpdate = jest.fn(async () => ({ count: 1 }));
jest.mock('@/lib/auth', () => ({
  auth: async () => ({ user: { id: 'admin', role: 'ADMIN' } }),
}));
jest.mock('@/lib/prisma', () => {
  const tx = {
    $queryRaw: async () => [{ role: 'ADMIN' }],
    adminAudit: { create: jest.fn() },
    catalogTransfer: { findFirst: async () => ({ created: true }) },
    product: {
      findMany: async () => [{ id: 'copy' }],
      findUniqueOrThrow: async () => ({
        sku: 'copy',
        trackInventory: true,
        inventory: { quantity: 0, reservedQuantity: 0 },
        variants: [],
      }),
      updateMany: () => mockUpdate(),
    },
  };
  return {
    prisma: {
      ...tx,
      $transaction: (fn: (arg: unknown) => Promise<unknown>) => fn(tx),
    },
  };
});
it('blocks publishing an unchecked copy by bulk status but preserves unpublishing', async () => {
  const publish = (status: string) =>
    POST(
      new NextRequest('http://localhost/api/products/bulk', {
        method: 'POST',
        body: JSON.stringify({
          action: 'update_status',
          productIds: ['copy'],
          data: { status },
        }),
      }),
    );
  expect((await publish('PUBLISHED')).status).toBe(409);
  expect(mockUpdate).not.toHaveBeenCalled();
  expect((await publish('DRAFT')).status).toBe(200);
  expect(mockUpdate).toHaveBeenCalledTimes(1);
});
