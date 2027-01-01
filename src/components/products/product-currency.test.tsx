import * as flights from '@/lib/cart/fly-to-cart';
import { fireEvent, render, screen } from '@testing-library/react';
import ProductCard from './product-card';
import { formatCatalogPrice, formatCurrency } from '@/lib/currency';

jest.mock('@/hooks/use-i18n', () => ({ useStaticTranslations: () => ({ t: (key: string) => key }) }));

it('keeps the catalog currency when adding yen to the cart', () => {
  const add = jest.fn();
  const product = { id: 'toy', name: 'Test', price: 500, currency: 'JPY' };
  render(<ProductCard product={product} onAddToCart={add} />);
  expect(screen.getByText(/JPY\s*500/)).toBeTruthy();
  fireEvent.click(screen.getByText('addToCart'));
  expect(add).toHaveBeenCalledWith(expect.objectContaining(product));
});

it('renders original order units, without rounding away an irregular legacy amount', () => {
  expect(formatCurrency(12.99, 'USD')).toBe('$12.99');
  expect(formatCurrency(500, 'JPY')).toBe('¥500');
  expect(formatCurrency(500.5, 'JPY')).toBe('¥500.5');
});

it('does not present a single total for mixed or missing currencies', async () => {
  const { cartCurrency } = await import('@/lib/currency');
  expect(cartCurrency([{ currency: 'JPY' }, { currency: 'jpy' }])).toBe('JPY');
  expect(cartCurrency([{ currency: 'USD' }, { currency: 'JPY' }])).toBeNull();
  expect(cartCurrency([{}])).toBeNull();
});

it('prioritizes the offer instead of overlaying two labels on one photo', () => {
  render(<ProductCard product={{ id: 'bag', name: 'Bag', currency: 'USD', price: 60, originalPrice: 80, featured: true }} />);
  expect(screen.getByText('specialOffer')).toBeTruthy();
  expect(screen.queryByText('featured')).toBeNull();
});

it('distinguishes yuan and yen in both supported languages', () => {
  for (const locale of ['zh-CN', 'en-US']) {
    expect(formatCatalogPrice(500, 'JPY', locale)).toMatch(/^JPY\s*500$/);
    expect(formatCatalogPrice(500, 'CNY', locale)).toMatch(/^CNY\s*500\.00$/);
  }
});

jest.mock('@/lib/cart/fly-to-cart', () => ({ flyToCart: jest.fn(), flyToWishlist: jest.fn() }));

it('shows the computed saving on the photo only when discounts are enabled', () => {
  const product = { id: 'bag', name: 'Bag', currency: 'USD', price: 60, originalPrice: 80 };
  const view = render(<ProductCard product={product} />);
  const offer = screen.getByText('specialOffer');
  expect(offer.closest('a')?.textContent).toContain('-25%');
  view.rerender(<ProductCard product={product} showDiscount={false} />);
  expect(screen.queryByText('specialOffer')).toBeNull();
  expect(screen.queryByText(/25%/)).toBeNull();
});

it('keeps quick add and wishlist flights without animating removals or variant selection', () => {
  const { flyToCart: cart, flyToWishlist: wish } = flights;
  jest.clearAllMocks();
  const props = {
    product: { id: 'bag', name: 'Bag', currency: 'USD', price: 60, image: '/bag.jpg' },
    onAddToCart: jest.fn(),
    onAddToWishlist: jest.fn(),
  };
  const view = render(<ProductCard {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'addToCart' }));
  fireEvent.click(screen.getByRole('button', { name: 'addToWishlist' }));
  expect(cart).toHaveBeenCalledWith(expect.any(HTMLElement), '/bag.jpg');
  expect(wish).toHaveBeenCalledWith(expect.any(HTMLElement), '/bag.jpg');
  expect(props.onAddToWishlist).toHaveBeenCalledWith('bag');
  view.rerender(<ProductCard {...props} isWishlisted product={{ ...props.product, requiresVariant: true }} />);
  fireEvent.click(screen.getByRole('button', { name: 'removeFromWishlist' }));
  expect(wish).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'addToCart' })).toBeNull();
  expect(screen.getByRole('link', { name: 'chooseVariant' }).getAttribute('href')).toMatch(/#options$/);

});
