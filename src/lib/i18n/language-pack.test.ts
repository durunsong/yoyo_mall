import { validatePack } from './language-pack';

const base = {
  checkout: { result: { login: 'Sign in' } },
  cart: { empty: 'Empty' },
  navigation: { products: 'Products', unread: '{{count}} unread' },
};

test('reports missing keys and variable drift before publication, without masking gaps', () => {
  const bad = validatePack(base, {
    checkout: {},
    cart: base.cart,
    navigation: { unread: '{{number}}' },
  });
  expect(bad.errors).toEqual(
    expect.arrayContaining(['checkout.result.login', 'navigation.unread']),
  );
  expect(bad.missing).toContain('navigation.products');
  expect(bad.covered).toBe(1);
  expect(bad.total).toBe(4);
});

test('fills only optional gaps and never interprets keys, markup or executable expressions', () => {
  const input = { ...base, navigation: { unread: '未読 {{count}}' } };
  const report = validatePack(base, input);
  expect(report.errors).toEqual([]);
  expect(report.dictionaries.navigation).toEqual({
    products: 'Products',
    unread: '未読 {{count}}',
  });
  for (const bad of [
    null,
    [],
    { ...base, admin: {} },
    { ...base, cart: { empty: '<script>x</script>' } },
    { ...base, cart: { empty: '{{x()}}' } },
    { ...base, cart: { empty: 2 } },
    JSON.parse('{"__proto__":{"x":true}}'),
  ]) {
    expect(validatePack(base, bad).errors.length).toBeGreaterThan(0);
  }
});
