import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useCartStore } from '@/store/cart-store';
import { CartSync, CartStatus } from './cart-sync';
import { changeCartLine, refreshCart, addToCart } from '@/lib/cart/sync';

let mockUser = 'a';
jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: { user: { id: mockUser } } }),
}));
jest.mock('@/hooks/use-i18n', () => ({ useStaticTranslations: () => ({ t: (key: string) => key }) }));
const originalFetch = global.fetch;
const api = jest.fn();
const state = useCartStore.getState;
const row = { id: 'line', productId: 'a', price: 12.99, currency: 'USD', product: { name: 'A' } };
const response = (quantity: number) => ({ ok: true, json: async () => ({
  success: true, data: { items: quantity ? [{ ...row, quantity }] : [] },
}) });
beforeEach(() => { mockUser = 'a'; global.fetch = api.mockReset(); });
afterEach(() => { global.fetch = originalFetch; });

it('distinguishes a failed restore from an empty cart and retries', async () => {
  api.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(response(2));
  render(<><CartSync /><CartStatus /></>);
  expect(state().syncStatus).toBe('loading');
  fireEvent.click(await screen.findByRole('button', { name: 'retry' }));
  await waitFor(() => expect(state().syncStatus).toBe('ready'));
  expect(state().items[0]).toMatchObject({ name: 'A', quantity: 2, currency: 'USD' });
  api.mockResolvedValueOnce(response(0));
  await act(async () => { await refreshCart(); });
  expect(state().items).toEqual([]);
});

it('discards a late response from the previous account', async () => {
  let release!: (value: unknown) => void;
  api.mockReturnValueOnce(new Promise(resolve => { release = resolve; })).mockResolvedValueOnce(response(1));
  const view = render(<CartSync />);
  mockUser = 'b';
  view.rerender(<CartSync />);
  await waitFor(() => expect(state().syncStatus).toBe('ready'));
  await act(async () => release(response(9)));
  expect(state().items[0].quantity).toBe(1);
});

it('queues update then removal and uses the confirmed quantity for deletion', async () => {
  api.mockResolvedValueOnce(response(1)).mockResolvedValueOnce(response(2)).mockResolvedValueOnce(response(2))
    .mockResolvedValueOnce(response(0)).mockResolvedValueOnce(response(0));
  render(<CartSync />);
  await waitFor(() => expect(state().syncStatus).toBe('ready'));
  const update = changeCartLine('line', 2);
  const remove = changeCartLine('line', 0);
  expect(state().syncStatus).toBe('syncing');
  await Promise.all([update, remove]);
  expect(api.mock.calls.map(([, init]) => init?.method ?? 'GET')).toEqual(['GET', 'PUT', 'GET', 'DELETE', 'GET']);
  expect(api.mock.calls[3][1].headers['x-cart-quantity']).toBe('2');
  expect(state().items).toEqual([]);
  expect(state().syncStatus).toBe('ready');
});

it('does not replay an ambiguous add or use an unconfirmed quantity', async () => {
  api.mockResolvedValueOnce(response(1)).mockRejectedValueOnce(Error('offline')).mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce(response(2));
  render(<CartSync />);
  await waitFor(() => expect(state().syncStatus).toBe('ready'));
  await expect(addToCart('a')).rejects.toThrow();
  expect(state().items[0].quantity).toBe(1);
  expect(state().syncStatus).toBe('error');
  await refreshCart();
  expect(state().items[0].quantity).toBe(2);
  expect(api.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
});

it('refetches a cross-tab update arriving during the post-write snapshot', async () => {
  let release!: (result: unknown) => void;
  api.mockResolvedValueOnce(response(1)).mockResolvedValueOnce(response(2))
    .mockReturnValueOnce(new Promise(resolve => { release = resolve; })).mockResolvedValueOnce(response(3));
  render(<CartSync />);
  await waitFor(() => expect(state().syncStatus).toBe('ready'));
  const update = changeCartLine('line', 2);
  await waitFor(() => expect(api).toHaveBeenCalledTimes(3));
  window.dispatchEvent(new Event('focus'));
  release(response(2));
  await update;
  await waitFor(() => expect(state().items[0].quantity).toBe(3));
});
