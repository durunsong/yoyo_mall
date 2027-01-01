import { categoryCovers } from './category-covers';
import { prisma } from '@/lib/prisma';
import { projectRows } from '@/lib/server/catalog-prices';

jest.mock('@/lib/prisma', () => ({
  prisma: { category: { findMany: jest.fn() } },
}));
jest.mock('@/lib/server/catalog-prices', () => ({
  catalogScope: async () => ({ market: { countryCode: 'CA' } }),
  projectRows: jest.fn(),
  priceFields: {},
}));
jest.mock('@/lib/server/product-operations', () => ({ forSale: () => ({}) }));
jest.mock('@/lib/server/products', () => ({ availableProducts: () => ({}) }));

it('preserves category artwork and only falls back to products available in this market', async () => {
  const categories = ['a', 'b', 'c'].map(id => ({
    id,
    slug: id,
    name: id,
    productCount: 1,
    image: id === 'a' ? '/configured.jpg' : null,
  }));
  (prisma.category.findMany as jest.Mock).mockResolvedValue([{ products: [] }]);
  (projectRows as jest.Mock).mockResolvedValue([
    { categoryId: 'b', images: [{ url: '/available.jpg' }], marketStock: true },
    { categoryId: 'c', images: [{ url: '/hidden.jpg' }], marketStock: false },
  ]);
  expect((await categoryCovers(categories)).map(c => c.image)).toEqual([
    '/configured.jpg',
    '/available.jpg',
    null,
  ]);
});
