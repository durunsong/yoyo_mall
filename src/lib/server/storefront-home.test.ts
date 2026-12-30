import { homePlan, shelves, safeHomeUrl } from './storefront-home';
import type { HomepageProduct } from '@/types/product';
const section = (ids: string[], order = 1) => ({
  type: 'product-section',
  enabled: true,
  order,
  config: { type: 'featured', productIds: ids, limit: 3 },
});
test('honors module order, ignores disabled and unsupported claims and deduplicates selected products', () => {
  const plan = homePlan([
    section(['b', 'a', 'deleted'], 2),
    section(['a', 'c', 'c']),
    { ...section(['d']), enabled: false },
    { type: 'banner', enabled: false },
    { type: 'category-nav', enabled: false },
    {
      type: 'product-section',
      enabled: true,
      config: { type: 'bestseller', productIds: ['d'] },
    },
    null,
  ]);
  expect(plan.banner).toBe(false);
  expect(plan.categories).toBe(false);
  const products = ['a', 'b', 'c', 'd'].map(id => ({ id }) as HomepageProduct);
  const { featured, catalog } = shelves(plan, products, products);
  expect(featured.map(p => p.id)).toEqual(['a', 'c', 'b']);
  expect(catalog.map(p => p.id)).toEqual(['d']);
});
test('empty configuration does not turn the latest product into a bestseller', () => {
  const plan = homePlan([]);
  expect(shelves(plan, [], [{ id: 'a' } as HomepageProduct]).featured).toEqual(
    [],
  );
  expect(safeHomeUrl('javascript:void(0)')).toBeUndefined();
  expect(safeHomeUrl('//example.invalid')).toBeUndefined();
  expect(safeHomeUrl('/products/one')).toBe('/products/one');
});

test('keeps ordered shelf titles, limits, and display options without empty duplicates', () => {
  const products = ['a', 'b', 'c'].map(id => ({ id }) as HomepageProduct);
  const first = section(['a', 'b']);
  const plan = homePlan([
    section(['a', 'b'], 2),
    {
      ...first,
      config: {
        ...first.config,
        title: ' Summer ',
        subtitle: 'New',
        limit: 1,
        layout: 'carousel',
        showPrice: false,
      },
    },
    section(['a'], 3),
  ]);
  expect(shelves(plan, products, products).sections).toMatchObject([
    {
      title: 'Summer',
      subtitle: 'New',
      layout: 'carousel',
      showPrice: false,
      products: [{ id: 'a' }],
    },
    { products: [{ id: 'b' }] },
  ]);
});

test('reads enabled category and banner options, ignoring invalid intervals and legacy arrays', () => {
  const plan = homePlan([
    { type: 'banner', enabled: true, config: { autoplay: true, interval: 4 } },
    {
      type: 'category-nav',
      enabled: true,
      config: {
        title: ' Shop ',
        limit: 16,
        displayType: 'list',
        showIcon: false,
      },
    },
  ]);
  expect(plan.autoplaySeconds).toBe(4);
  expect(plan.categoryOptions).toEqual({
    title: 'Shop',
    limit: 16,
    displayType: 'list',
    showIcon: false,
  });
  expect(
    homePlan([{ type: 'banner', enabled: true, config: [] }]).autoplaySeconds,
  ).toBe(0);
  expect(
    homePlan([
      {
        type: 'banner',
        enabled: true,
        config: { autoplay: true, interval: -1 },
      },
    ]).autoplaySeconds,
  ).toBe(5);
});
