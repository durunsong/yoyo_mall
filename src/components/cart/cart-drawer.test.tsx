import { fireEvent, render, screen } from '@testing-library/react';
import { useCartStore } from '@/store/cart-store';
import { CartDrawer } from './cart-drawer';

const mockOpen = jest.fn();
jest.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }));
jest.mock('@/hooks/use-i18n', () => ({ useStaticTranslations: () => ({ locale: 'en-US', t: (key: string) => key }) }));
jest.mock('@/hooks/use-auth-modal', () => ({ useAuthModal: () => ({ openModal: mockOpen }) }));
jest.mock('@/components/layout/shopping-preference-button', () => ({ ShoppingPreferenceButton: () => null }));

it('keeps guest items when continuing through the login modal', () => {
  const item = { id: 'line', productId: 'p', price: 12, currency: 'USD', quantity: 2, name: 'Bag', image: '' };
  useCartStore.setState({ owner: null, items: [item], syncStatus: 'ready', isOpen: true });
  render(<CartDrawer />);
  expect(screen.getByRole('link', { name: 'shoppingCart' }).getAttribute('href')).toBe('/cart');
  fireEvent.click(screen.getByRole('button', { name: 'proceedToCheckout' }));
  expect(mockOpen).toHaveBeenCalledWith('login');
  expect(useCartStore.getState().isOpen).toBe(false);
  expect(useCartStore.getState().items).toEqual([item]);
});
