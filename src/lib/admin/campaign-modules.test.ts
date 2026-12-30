/** @jest-environment node */
import { prepareModules } from './campaign-modules';

const legacy = {
  type: 'product-section',
  enabled: true,
  config: {
    type: 'featured',
    productIds: ['sku'],
    image: '/keep.png',
    extra: 25,
  },
  unknown: 9,
};
test('backfill twice and merge a single language after reordering by persistent id', () => {
  const modules = prepareModules([legacy, { ...legacy, id: 'other' }])!;
  expect(modules).toHaveLength(2);
  expect(modules[0].id).toBeTruthy();
  expect(prepareModules(modules)).toEqual(modules);
  const zh = prepareModules([
    {
      ...modules[0],
      translations: { 'zh-CN': { title: '本周精选', subtitle: '保留' } },
    },
    modules[1],
  ])!;
  const updated = prepareModules(
    [
      modules[1],
      { ...modules[0], translations: { 'en-US': { title: 'Weekly Picks' } } },
    ],
    zh,
  )!;
  expect(updated[1]).toMatchObject({
    ...legacy,
    translations: {
      'zh-CN': { title: '本周精选', subtitle: '保留' },
      'en-US': { title: 'Weekly Picks' },
    },
  });
  expect(updated[0].translations).toEqual({});
});
test('reject duplicate keys and invalid links without changing the previous record', () => {
  const row = { ...legacy, id: 'a' };
  expect(prepareModules([row, row])).toBeNull();
  expect(
    prepareModules([{ ...row, config: { linkUrl: 'javascript:bad' } }]),
  ).toBeNull();
  expect(
    prepareModules([{ ...row, config: [{ image: '//bad.invalid' }] }]),
  ).toBeNull();
});

test('only explicitly confirmed merchandising with a real catalog destination can be published', () => {
  const item = {
    id: 'promo',
    enabled: true,
    type: 'promo-banner',
    config: { title: 'Sale', confirmed: true, linkUrl: '/admin' },
  };
  expect(prepareModules([item])).toBeNull();
  expect(
    prepareModules([
      {
        ...item,
        config: { ...item.config, linkUrl: '/products?category=summer' },
      },
    ]),
  ).toHaveLength(1);
  expect(
    prepareModules([{ ...item, config: { title: 'legacy sample' } }])![0]
      .config,
  ).toEqual({ title: 'legacy sample' });
});
