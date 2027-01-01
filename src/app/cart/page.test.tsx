import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

it('selects cart lines for removal only, allows cancellation and preserves the unselected line', async () => {
  const original = global.fetch;
  const blue = { ...item, id: 'blue', name: 'Blue' };
  const third = { ...item, id: 'third', name: 'Third' };
  useCartStore.setState({ owner: 'a', items: [item, blue, third], syncStatus: 'ready' });
  global.fetch = jest.fn().mockResolvedValue({
    ok: true, json: async () => ({ success: true, data: { items: [{ ...blue, product: blue }] } }),
  });
  try {
    render(<CartPage />);
    const [all, , second] = screen.getAllByRole('checkbox');
    fireEvent.click(all);
    fireEvent.click(second);
    expect((all as HTMLInputElement).indeterminate).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /removeSelected/ }));
    fireEvent.click(screen.getByText('cancel'));
    expect(global.fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /removeSelected/ }));
    fireEvent.click(screen.getByText('confirm'));
    await screen.findByText('Blue');
    await waitFor(() => expect(screen.queryByText('Third')).toBeNull());
    expect(global.fetch).toHaveBeenCalledWith('/api/cart/remove', expect.objectContaining({
      body: JSON.stringify({ items: [{ id: 'line', quantity: 3 }, { id: 'third', quantity: 3 }] }),
    }));
  } finally {
    global.fetch = original;
  }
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
