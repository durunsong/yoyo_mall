/** @jest-environment node */
import { GET } from './route';
import { prisma } from '@/lib/prisma';
import { rankedRows } from '@/lib/server/catalog-prices';

jest.mock('@/lib/prisma', () => ({
  prisma: { product: { findMany: jest.fn() } },
}));
jest.mock('@/lib/server/search-prompts', () => ({
  storefrontPrompts: async () => ({
    en: '',
    zh: '',
    items: [],
    suggestions: true,
  }),
}));
jest.mock('@/lib/server/storefront-locale', () => ({
  storefrontLocale: async () => 'en-US',
}));
jest.mock('@/lib/server/localize-catalog', () => ({
  shoppingLanguage: async () => ({ target: 'en-US' }),
  localizeCatalog: jest.fn(),
}));
jest.mock('@/lib/server/catalog-prices', () => ({
  catalogScope: async () => ({
    currency: 'JPY',
    market: { countryCode: 'JP' },
  }),
  rankedRows: jest.fn(),
}));
jest.mock('@/lib/server/product-operations', () => ({ forSale: () => ({}) }));
jest.mock('@/lib/server/products', () => ({ availableProducts: () => ({}) }));

it('caps discovery before market pricing, discards unavailable rows and never exposes the base price', async () => {
  (prisma.product.findMany as jest.Mock)
    .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }])
    .mockResolvedValueOnce([
      {
        id: 'a',
        name: 'Studio',
        category: { name: 'Audio' },
        images: [{ url: '/studio.png' }],
        currency: 'USD',
        price: 99,
      },
    ]);
  (rankedRows as jest.Mock).mockResolvedValue([
    { id: 'a', price: 500, marketStock: true },
    { id: 'b', price: 400, marketStock: false },
  ]);
  const response = await GET(
    new Request(
      'https://example.test/api/search/suggestions?mode=recommend&cards=1',
    ),
  );
  expect((await response.json()).items).toEqual([
    {
      href: '/products/a',
      label: 'Studio',
      product: {
        name: 'Studio',
        category: 'Audio',
        image: '/studio.png',
        price: 500,
        currency: 'JPY',
      },
    },
  ]);
  expect(prisma.product.findMany).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({ take: 12 }),
  );
});
