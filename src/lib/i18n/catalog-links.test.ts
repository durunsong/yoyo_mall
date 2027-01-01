import { localLink, switchTarget } from './locale';
import { resetPriceFilters } from '../shopping-preferences';

test('shared product and category retain variant and filters across languages', () => {
  expect(
    switchTarget(
      '/en-US/products/travel-bag',
      '?variant=blue&lang=en-US',
      'zh-CN',
    ),
  ).toBe('/zh-CN/products/travel-bag?variant=blue');
  expect(
    switchTarget('/zh-CN/categories/bags', '?search=red&page=2', 'en-US'),
  ).toBe('/en-US/categories/bags?search=red&page=2');
  for (const path of [
    '/account/orders',
    '/payment/success',
    '/checkout/success',
    '/admin/products',
    '/api/products',
  ])
    expect(switchTarget(path, '?lang=en-US', 'zh-CN')).toBe(
      path + '?lang=en-US',
    );
});
test('localized list price filters expire on currency change only', () => {
  for (const pathname of [
    '/en-US/products',
    '/zh-CN/categories/bags',
    '/ja-JP/products',
  ]) {
    const location = { pathname, search: '?search=abc&minPrice=3&page=2' };
    expect(resetPriceFilters(location, 'IE.EUR', 'USD')).toBe('?search=abc');
    expect(resetPriceFilters(location, 'IE.EUR', 'EUR')).toBe(location.search);
  }
});
test.each(['zh-CN', 'en-US', 'ja-JP'])(
  'banner links follow %s without rewriting external or private destinations',
  locale => {
    for (const path of [
      '/products',
      '/products?category=fashion',
      '/products/calm-serum-30',
      '/categories/computers',
      '#top',
    ]) {
      const expected = `/${locale}${path}`;
      expect(localLink(locale, '/zh-CN' + path)).toBe(expected);
      expect(localLink(locale, expected)).toBe(expected);
    }
    for (const href of [
      'https://example.org/zh-CN/products',
      '//example.org',
      '/admin/products',
      '/account',
    ])
      expect(localLink(locale, href)).toBe(href);
  },
);
