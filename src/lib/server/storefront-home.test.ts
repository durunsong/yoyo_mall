/** @jest-environment node */
import { copyFor, translationsSchema } from '@/lib/i18n/campaign';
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

test('operational titles follow the module across reorder, never the legacy title or position', () => {
  const weekly = {
    ...section(['one'], 2),
    id: 'a',
    translations: {
      'zh-CN': { title: '本周精选' },
      'en-US': { title: 'Weekly Picks' },
    },
  };
  const original = {
    ...section(['two']),
    id: 'b',
    config: { ...section(['two']).config, title: '精选商品' },
  };
  expect(
    homePlan([weekly, original], 'en-US').sections.map(s => s.title),
  ).toEqual(['精选商品', 'Weekly Picks']);
  expect(
    homePlan([original, { ...weekly, order: 0 }], 'zh-CN').sections.map(
      s => s.title,
    ),
  ).toEqual(['本周精选', '精选商品']);
});

test('a missing English image uses the original asset, not the Chinese promotion', () => {
  const banner = { imageUrl: '/original.png', altText: 'Original' };
  const translations = {
    'zh-CN': { imageUrl: '/zh.png', altText: '大促' },
    'en-US': { altText: 'Sale' },
  };
  expect({ ...banner, ...copyFor(translations, 'en-US', 'zh-CN') }).toEqual({
    imageUrl: '/original.png',
    altText: 'Sale',
  });
  expect(
    translationsSchema.safeParse({ 'en-US': { imageUrl: 'javascript:bad' } })
      .success,
  ).toBe(false);
});

test('six ordered modules share one plan; unconfirmed samples, invalid targets and unknowns stay hidden', () => {
  const tile = {
    type: 'brand-showcase',
    id: 'brand',
    enabled: true,
    order: 4,
    config: { title: 'Original', linkUrl: '/products/a', confirmed: true },
    translations: { 'en-US': { title: 'Studio', imageUrl: '/en.jpg' } },
  };
  const plan = homePlan([
    { type: 'banner', enabled: true, order: 1 },
    { ...tile, id: 'card', type: 'content-cards', order: 6 },
    { ...tile, id: 'promo', type: 'promo-banner', order: 2 },
    { type: 'category-nav', enabled: true, order: 3 },
    tile,
    section(['a'], 5),
    { ...tile, id: 'legacy', config: { title: 'Sample' } },
    { ...tile, type: 'unknown' },
    ...[
      '//bad',
      '/admin',
      '/products/..',
      '/products/a?redirect=x',
      'javascript:bad',
    ].map(linkUrl => ({ ...tile, config: { ...tile.config, linkUrl } })),
  ]);
  expect(plan.blocks.map(b => b.type)).toEqual([
    'banner',
    'promo-banner',
    'category-nav',
    'brand-showcase',
    'product-section',
    'content-cards',
  ]);
  expect(plan.blocks[3]).toMatchObject({
    config: { title: 'Studio', imageUrl: '/en.jpg' },
  });
  expect(
    homePlan([{ ...tile, enabled: false }]).blocks.map(b => b.type),
  ).toEqual(['banner', 'category-nav']);
});

test('published Japanese buttons override only their module, never another locale or graphic', () => {
  const translations = {
    'ja-JP': { buttonText: '今すぐ見る' },
    'en-US': { buttonText: 'View', imageUrl: '/english.webp' },
  };
  expect(copyFor(translations, 'ja-JP', 'en-US')).toEqual({
    buttonText: '今すぐ見る',
  });
  expect(copyFor(translations, 'en-US', 'en-US').buttonText).toBe('View');
  expect(translationsSchema.safeParse(translations).success).toBe(true);
});
