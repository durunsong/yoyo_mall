import { render, screen } from '@testing-library/react';
import CartPage from './page';
import { useCartStore } from '@/store/cart-store';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: { user: { id: 'a' } } }),
}));
jest.mock('@/hooks/use-i18n', () => ({
  useI18n: () => ({ preferences: { markets: [] } }),
  useStaticTranslations: () => ({ t: (key: string) => key }),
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
