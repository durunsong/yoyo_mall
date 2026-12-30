/** @jest-environment node */
import { readRows } from './catalog-template';
const row = {
  key: 'p1',
  operation: 'create',
  sku: 'G',
  name: '商品',
  description: ' ',
  currency: 'USD',
  categoryId: 'c',
  price: '22',
  images: [{ id: 'a', url: 'https://example.invalid/a.png' }],
  variants: [
    {
      id: 's',
      sku: 'G-S',
      name: 'small',
      price: '15',
      imageId: 'a',
      attributes: [],
      isActive: true,
    },
  ],
  translations: [
    { resource: 'variant:s', field: 'name', locale: 'zh-CN', text: '小号' },
  ],
  prices: [
    {
      unit: 'variant:s',
      marketId: 'm',
      currency: 'USD',
      enabled: true,
      price: '12',
    },
  ],
};
it('checks image, unit, currency, translation and duplicate identities before writing and treats blanks as untouched', () => {
  expect(readRows([row])[0].data?.description).toBeUndefined();
  for (const [field, patch] of Object.entries({
    'variants.0.imageId': { images: [] },
    'translations.0.resource': {
      translations: [{ ...row.translations[0], resource: 'product:foreign' }],
    },
    'prices.0.unit': { prices: [{ ...row.prices[0], unit: 'variant:other' }] },
    'prices.0.price': {
      prices: [{ ...row.prices[0], price: '1.23', currency: 'JPY' }],
    },
    'variants.0.sku': { variants: [{ ...row.variants[0], sku: 'G' }] },
    'images.0.url': { images: [{ id: 'a', url: 'javascript:alert(1)' }] },
  }))
    expect(readRows([{ ...row, ...patch }])[0].error).toContain(field);
  expect(readRows([row, { ...row, key: 'p2' }]).map(v => v.error)).toEqual([
    'sku',
    'sku',
  ]);
});
