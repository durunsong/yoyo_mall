import { canonicalPrivatePath } from './private-path';
import { destinationLabel } from '../destination-label';
import { footerPagesWithoutServices } from './support';

it('redirects locale-prefixed cart and checkout onto the real storefront routes', () => {
  expect(canonicalPrivatePath('/zh-CN/cart')).toBe('/cart');
  expect(canonicalPrivatePath('/en-US/checkout')).toBe('/checkout');
  expect(canonicalPrivatePath('/zh-CN/account/wishlist')).toBe(
    '/account/wishlist',
  );
  expect(canonicalPrivatePath('/cart')).toBeNull();
  expect(canonicalPrivatePath('/zh-CN/products')).toBeNull();
});

it('hides store pages that repeat the built-in service links', () => {
  expect(
    footerPagesWithoutServices([
      { href: '/pages/contact', name: '联系我们' },
      { href: '/pages/about', name: '关于' },
    ]).map(page => page.href),
  ).toEqual(['/pages/about']);
});

it('shows destination countries in the active storefront language', () => {
  expect(destinationLabel('US', 'United States', 'zh-CN')).toBe('美国');
  expect(destinationLabel('CN', '中国大陆', 'en-US')).toBe('China');
  expect(destinationLabel('US', 'United States', 'en-US')).toBe('United States');
});
