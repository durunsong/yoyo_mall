import sitemap from '@/app/sitemap';
import { catalogLanguages } from './public-index';
import { version } from './catalog-content';
const locales = ['zh-CN', 'en-US', 'ja-JP'];
jest.mock('server-only', () => ({}), { virtual: true });
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  cache: (fn: unknown) => fn,
}));
jest.mock('./storefront-locale', () => ({
  storefrontSettings: async () => ({ availableLanguages: locales }),
}));
jest.mock('./storefront-fields', () => ({
  storefrontFields: async () => ({ catalogTranslations: true }),
}));
jest.mock('./store-pages', () => ({ readPages: async () => [] }));
jest.mock('./service-releases', () => ({ serviceReleases: async () => [] }));
jest.mock('./service-copy', () => ({ serviceLanguages: async () => [] }));
jest.mock('./store-service', () => ({
  servicePublication: () => ({
    contacts: [{}],
    policies: Object.fromEntries(
      locales.map(code => [code, { shipping: ['ok'], faq: ['ok'] }]),
    ),
  }),
}));
jest.mock('@/lib/prisma', () => {
  const list = {
    findMany: async () => [{ id: 'one', name: '原文', slug: 'one' }],
  };
  return {
    prisma: {
      product: list,
      category: list,
      footerContact: list,
      storePage: { findMany: async () => [] },
      catalogTranslation: {
        findMany: async () =>
          ['product:one', 'category:one'].flatMap(resource =>
            locales
              .slice(1)
              .map(locale => ({
                resource,
                locale,
                text: 'name',
                published: true,
                source: true,
                sourceVersion: version('原文'),
              })),
          ),
      },
    },
  };
});
test('managed names retain the nonempty Chinese original, not stale translations', async () => {
  const resolve = await catalogLanguages(['product:one']);
  expect(resolve('product:one', '原文')).toEqual(locales);
  expect(resolve('product:one', '已修改')).toEqual(['zh-CN']);
  expect(resolve('product:one', ' ')).toEqual([]);
});
test('published services and live catalog have reciprocal alternates', async () => {
  const rows = await sitemap();
  for (const path of [
    'products/one',
    'categories/one',
    'deals',
    'shipping',
    'support',
    'faq',
    'contact',
    'help',
  ]) {
    const urls = rows.filter(r => r.url.endsWith('/' + path));
    expect(urls).toHaveLength(3);
    for (const entry of urls)
      expect(Object.values(entry.alternates!.languages!)).toEqual(
        urls.map(r => r.url),
      );
  }
  expect(rows.some(r => r.url.endsWith('/returns'))).toBe(false);
});
