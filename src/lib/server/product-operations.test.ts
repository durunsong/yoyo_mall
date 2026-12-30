import { operations } from './product-operations';
const option = {
  sku: 'SM',
  name: 'Small',
  price: 13.25,
  quantity: 4,
  lowStockThreshold: 2,
  isActive: true,
  image: null,
  attributes: [{ name: 'Size', value: 'S' }],
};
const input = {
  brand: 'New',
  saleFrom: '2026-12-31T00:00:00.000Z',
  saleUntil: null,
  saleCountries: ['GB'],
  variants: [
    option,
    { ...option, sku: 'LG', attributes: [{ name: 'Size', value: 'L' }] },
  ],
};
it('validates the complete timed draft; prices, SKU and attributes cannot be lost silently', () => {
  expect(operations.safeParse(input).success).toBe(true);
  for (const patch of [
    { saleUntil: input.saleFrom },
    { saleCountries: ['GB', 'GB'] },
    { variants: [option, option] },
    ...[
      { price: 0.001 },
      { quantity: -1 },
      { reservedQuantity: 0 },
      { attributes: [...option.attributes, { name: 'size', value: 'M' }] },
      { attributes: [{ name: '', value: 'L' }] },
    ].map(v => ({ variants: [{ ...option, ...v }] })),
  ])
    expect(operations.safeParse({ ...input, ...patch }).success).toBe(false);
});
