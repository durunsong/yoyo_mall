jest.mock('./shopping-preferences', () => ({ storedMarket: async () => '' }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: jest.fn().mockResolvedValue([]),
    inventory: { fields: { reservedQuantity: 'reservedQuantity' } },
    product: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
    },
    category: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
  },
}));

import { prisma } from '@/lib/prisma';
import { getHomepageProducts, getProductList } from '@/lib/server/products';
import { getActiveCategories, getTopCategories } from '@/lib/server/categories';

describe('catalog reads', () => {
  beforeEach(() => jest.clearAllMocks());

  it('distinguishes a failed homepage query from a genuinely empty shelf', async () => {
    jest.mocked(prisma.product.findMany).mockRejectedValueOnce(new Error('DATABASE_URL is missing'));

    await expect(getHomepageProducts()).rejects.toThrow();
    jest.mocked(prisma.product.findMany).mockResolvedValueOnce([]);
    await expect(getHomepageProducts()).resolves.toEqual([]);
  });

  it('distinguishes a query error from an empty catalog when product storage is unavailable', async () => {
    jest.mocked(prisma.product.findMany).mockRejectedValueOnce(new Error('DATABASE_URL is missing'));
    jest.mocked(prisma.product.count).mockRejectedValueOnce(new Error('DATABASE_URL is missing'));

    await expect(getProductList({})).resolves.toMatchObject({
      status: 'error', products: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1, hasNext: false, hasPrev: false },
    });
  });

  it('does not turn failed category reads into an empty list', async () => {
    jest.mocked(prisma.category.findMany).mockRejectedValue(new Error('DATABASE_URL is missing'));

    await expect(getTopCategories()).rejects.toThrow();
    await expect(getActiveCategories()).rejects.toThrow();
  });
});

test('only missing products yield null; storage failures can be retried', async () => {
  const { getProductDetail } = await import('./products');
  jest.mocked(prisma.product.findUnique).mockResolvedValueOnce(null).mockRejectedValueOnce(Error('offline'));
  await expect(getProductDetail('gone')).resolves.toBeNull();
  await expect(getProductDetail('retry')).rejects.toThrow('offline');
});
