import { fireEvent, render, screen } from '@testing-library/react';
import ProductCard from './product-card';
import { formatCurrency } from '@/lib/currency';

jest.mock('@/hooks/use-i18n', () => ({ useStaticTranslations: () => ({ t: (key: string) => key }) }));

it('keeps the catalog currency when adding yen to the cart', () => {
  const add = jest.fn();
  const product = { id: 'toy', name: 'Test', price: 500, currency: 'JPY' };
  render(<ProductCard product={product} onAddToCart={add} />);
  expect(screen.getByText('¥500')).toBeTruthy();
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
