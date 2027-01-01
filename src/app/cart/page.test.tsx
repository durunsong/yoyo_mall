import { fireEvent, render, screen } from '@testing-library/react';
import CartPage from './page';
import { useCartStore } from '@/store/cart-store';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: { user: { id: 'a' } } }),
}));
jest.mock('@/hooks/use-i18n', () => ({
  useI18n: () => ({ preferences: { markets: [] } }),
  useStaticTranslations: () => ({ locale: 'en-US', t: (key: string) => key }),
}));
jest.mock('@/hooks/use-auth-modal', () => ({ useAuthModal: () => ({ openModal: jest.fn() }) }));
jest.mock('@/components/layout/shopping-preference-button', () => ({
  ShoppingPreferenceButton: () => null,
}));
jest.mock('@/components/cart/delivery-estimate', () => ({
  DeliveryEstimate: () => null,
}));

const item = {
  id: 'line',
  productId: 'p1',
  name: 'Grip Non-slip Yoga Mat',
  price: 35,
  quantity: 3,
  currency: 'USD',
  image: '',
};

it('keeps cart lines visible while a quantity update is syncing', () => {
  useCartStore.setState({
    owner: 'a',
    items: [item],
    coupon: null,
    syncStatus: 'syncing',
  });
  render(<CartPage />);
  expect(screen.getByText('Grip Non-slip Yoga Mat')).toBeTruthy();
  expect(document.querySelector('.skeleton-wave')).toBeNull();
  expect(screen.getByRole('button', { name: 'proceedToCheckout' }).hasAttribute('disabled')).toBe(true);
});

it('still shows the cart skeleton on the first empty load', () => {
  useCartStore.setState({
    owner: 'a',
    items: [],
    coupon: null,
    syncStatus: 'loading',
  });
  render(<CartPage />);
  expect(screen.queryByText('shoppingCart')).toBeNull();
});

it('keeps the selected variant on the detail link and continues to checkout when ready', () => {
  useCartStore.setState({
    owner: 'a',
    items: [{ ...item, variantId: 'blue/1', attributes: [{ name: 'Color', value: 'Blue' }] }],
    coupon: null,
    syncStatus: 'ready',
  });
  render(<CartPage />);
  expect(screen.getByText('Color: Blue')).toBeTruthy();
  expect(screen.getByRole('link', { name: item.name }).getAttribute('href'))
    .toBe('/en-US/products/p1?variant=blue%2F1');
  fireEvent.click(screen.getByRole('button', { name: 'proceedToCheckout' }));
  expect(mockPush).toHaveBeenCalledWith('/checkout');
});
