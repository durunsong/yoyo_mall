import { generateProductSEO } from './seo-metadata';
import { switchTarget } from '@/lib/i18n/locale';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { prisma } from '@/lib/prisma';
jest.mock('@/lib/server/public-index', () => ({
  siteLanguages: async () => ['zh-CN', 'en-US'],
  serviceIndex: async () => new Map(),
  articleLanguages: async () => new Map(),
  catalogLanguages: async () => () => [],
}));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    product: { findMany: jest.fn() },
    category: { findMany: jest.fn() },
  },
}));
test('canonical, locale and availability match the selected public product', () => {
  const meta = generateProductSEO({
    id: 'old',
    locales: ['en-US', 'zh-CN'],
    name: 'Bag',
    description: 'Bag',
    currency: 'EUR',
    price: 15,
    images: ['/bag.png'],
    inStock: false,
    locale: 'en-US',
  });
  expect(meta.alternates?.canonical).toEqual(
    expect.stringMatching(/\/en-US\/products\/old$/),
  );
  expect(meta.other?.['product:availability']).toBe('out of stock');
  expect(meta.openGraph?.locale).toBe('en_US');
  expect(
    switchTarget('/products/old', '?tab=reviews&lang=en-US', 'zh-CN'),
  ).toBe('/zh-CN/products/old?tab=reviews');
});
test('only active categories and published products join public sitemap', async () => {
  jest.mocked(prisma.product.findMany).mockResolvedValue([]);
  jest.mocked(prisma.category.findMany).mockResolvedValue([]);
  const urls = (await sitemap()).map(x => x.url);
  expect(urls.some(url => /account|cart|checkout/.test(url))).toBe(false);
  expect(prisma.category.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { isActive: true } }),
  );
  expect(prisma.product.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        status: 'PUBLISHED',
        category: { isActive: true },
      }),
    }),
  );
  expect(JSON.stringify(robots().rules)).toContain('/payment');
});
