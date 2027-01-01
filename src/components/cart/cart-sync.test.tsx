import { randomUUID } from 'node:crypto';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useCartStore } from '@/store/cart-store';
import { CartSync, CartStatus } from './cart-sync';
import { removeCartLines, changeCartLine, refreshCart, addToCart } from '@/lib/cart/sync';

let mockUser = 'a';
let mockPrevious = '';
jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: mockUser ? 'authenticated' : 'unauthenticated', data: mockUser ? { user: { id: mockUser } } : null }),
}));
jest.mock('@/hooks/use-i18n', () => ({ useI18n: () => ({ preferences: { previous: mockPrevious } }), useStaticTranslations: () => ({ t: (key: string) => key }) }));
const originalFetch = global.fetch;
const api = jest.fn();
const state = useCartStore.getState;
const row = { id: 'line', productId: 'a', price: 12.99, currency: 'USD', product: { name: 'A' } };
const response = (quantity: number) => ({ ok: true, json: async () => ({
  success: true, data: { items: quantity ? [{ ...row, quantity }] : [] },
}) });
beforeEach(() => { mockUser = 'a'; mockPrevious = ''; global.fetch = api.mockReset(); });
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

it('discards a late same-account snapshot after a market change', async () => {
  let release!: (value: unknown) => void;
  api.mockReturnValueOnce(new Promise(resolve => { release = resolve; })).mockResolvedValueOnce({
    ok: true, json: async () => ({ success: true, data: { items: [{ ...row, quantity: 2, currency: 'EUR', price: 9 }] } }),
  });
  const view = render(<CartSync />);
  mockPrevious = 'US.EUR';
  view.rerender(<CartSync />);
  await waitFor(() => expect(state().syncStatus).toBe('ready'));
  await act(async () => release(response(7)));
  expect(state().items[0]).toMatchObject({ quantity: 2, price: 9, currency: 'EUR' });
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


it('stores only guest selection, restores it, and isolates the pending review across accounts', async () => {
  const original = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
  Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: randomUUID });
  mockUser = '';
  api.mockImplementation(async (url, init) => {
    if (url === '/api/cart') return response(0);
    const { items } = JSON.parse(init.body);
    return { ok: true, json: async () => ({ state: 'review', version: 'v1', items: items.map((item: object) => ({ ...item, name: 'Guest A', price: 12, currency: 'USD', available: 9, image: '' })) }) };
  });
  const view = render(<CartSync />);
  await act(async () => { await addToCart('a', 2, 'red'); });
  expect(state().items[0]).toMatchObject({ variantId: 'red', quantity: 2 });
  await act(async () => {
    await addToCart('a', 1, 'blue');
    await addToCart('b', 1);
    await removeCartLines(state().items.slice(1));
  });
  expect(state().items.map(i => i.variantId)).toEqual(['red']);
  const draft = JSON.parse(localStorage.getItem('yoyo:guest')!);
  expect(draft.items).toEqual([{ productId: 'a', variantId: 'red', quantity: 2 }]);
  view.unmount();
  const restored = render(<CartSync />);
  await waitFor(() => expect(state().items[0]?.quantity).toBe(2));
  mockUser = 'a';
  restored.rerender(<CartSync />);
  await screen.findByText(/Guest A/);
  mockUser = 'b';
  restored.rerender(<CartSync />);
  await waitFor(() => expect(state().syncStatus).toBe('ready'));
  expect(screen.queryByText(/Guest A/)).toBeNull();
  expect(state().items).toEqual([]);
  expect(localStorage.getItem('yoyo:guest')).toBeNull();
  localStorage.removeItem('yoyo:guest:a');
  if (original) Object.defineProperty(crypto, 'randomUUID', original);
  else Reflect.deleteProperty(crypto, 'randomUUID');
});
