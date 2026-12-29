import { buildProductQueryString, buildProductSearchHref } from '@/lib/products/query';

describe('buildProductQueryString', () => {
  it('clears all catalog filters when reset is requested', () => {
    expect(
      buildProductQueryString({
        pathname: '/products',
        currentSearch: 'search=phone&category=mobile&sortBy=price&sortOrder=asc&page=3',
        overrides: { reset: true },
      }),
    ).toBe('/products');
  });

  it('preserves the active filter while returning to the first page', () => {
    expect(
      buildProductQueryString({
        pathname: '/products',
        currentSearch: 'category=mobile&page=3',
        overrides: { page: 1 },
      }),
    ).toBe('/products?category=mobile');
  });
});

describe('buildProductSearchHref', () => {
  it('encodes a trimmed search term once', () => {
    expect(buildProductSearchHref('  red shoes  ')).toBe('/products?search=red+shoes');
    expect(buildProductSearchHref('')).toBe('/products');
  });
});

it('keeps stock, price and category in a shared URL and clears filters individually', () => {
  const pathname = '/products';
  const currentSearch = 'category=c&minPrice=0&maxPrice=25&inStock=1&page=3&limit=1';
  expect(buildProductQueryString({ pathname, currentSearch, overrides: { page: 2 } })).toBe('/products?category=c&minPrice=0&maxPrice=25&inStock=1&page=2&limit=1');
  expect(buildProductQueryString({ pathname, currentSearch, overrides: { minPrice: null, inStock: false, page: 1 } })).toBe('/products?category=c&maxPrice=25&limit=1');
});
