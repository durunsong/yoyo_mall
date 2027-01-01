/** @jest-environment node */
import { getActiveCategories } from './categories';
import { prisma } from '@/lib/prisma';
jest.mock('./catalog-prices', () => ({ catalogScope: async () => null }));
jest.mock('./localize-catalog', () => ({ localizeCatalog: async () => {} }));
jest.mock('./public-cache', () => ({
  publicRead: (_: string, tags: string[], read: () => Promise<unknown>) => {
    let result: Promise<unknown>;
    return () => (result ??= read());
  },
}));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    category: {
      findMany: jest.fn(async () => [{ id: 'c', name: '分类', slug: 'cat' }]),
    },
    product: {
      groupBy: jest
        .fn()
        .mockResolvedValueOnce([{ categoryId: 'c', _count: { _all: 1 } }])
        .mockResolvedValueOnce([]),
    },
  },
}));
test('cached category metadata cannot freeze a guest sale window', async () => {
  expect(await getActiveCategories()).toMatchObject([{ productCount: 1 }]);
  expect(await getActiveCategories()).toEqual([]);
  expect(prisma.category.findMany).toHaveBeenCalledTimes(1);
  expect(prisma.product.groupBy).toHaveBeenCalledTimes(2);
});
