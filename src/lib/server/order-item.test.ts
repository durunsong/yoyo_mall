import { historicalItem } from './order-item';
test('transaction wording and SKU win over new catalog text even for string snapshots', () => {
  const variant = {
    name: 'Ocean blue',
    sku: 'AB-01',
    attributes: [{ name: 'Shade', value: 'Azure' }],
  };
  const live = { name: 'live', sku: 'new' };
  const item = {
    productSnapshot: JSON.stringify({ name: 'Writing desk', variant }),
    product: { name: 'Desk new' },
    variant: live,
  };
  expect(historicalItem(item)).toMatchObject({
    displayName: 'Writing desk',
    variant,
  });
  expect(historicalItem({ ...item, productSnapshot: 'broken' })).toMatchObject({
    displayName: 'Desk new',
    variant: live,
  });
});
test('invalid legacy fields cannot reach JSX or attribute.map', () => {
  const productSnapshot = {
    variant: { name: 'Old', sku: {}, attributes: 'legacy' },
  };
  expect(historicalItem({ productSnapshot, product: null }).variant).toEqual({
    name: 'Old',
  });
});
