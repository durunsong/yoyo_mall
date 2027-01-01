import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import WishlistPage from './page';
import { useWishlistStore } from '@/store/wishlist-store';
import { WishlistSync } from '@/components/wishlist/wishlist-sync';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: { user: { id: 'a' } } }),
}));
jest.mock('@/hooks/use-i18n', () => ({
  useStaticTranslations: () => ({ locale: 'en-US', t: (key: string, args?: { name?: string }) => args?.name || key }),
}));

const rows = ['Mug', 'Bag'].map(name => ({
  id: name, createdAt: '2026-12-01',
  product: { id: name, name, price: 10, currency: 'USD', images: [], category: { name: 'Kitchen' } },
}));
const ok = (data = rows) => ({ ok: true, json: async () => ({ success: true, data }) });
const original = global.fetch;
afterEach(() => { global.fetch = original; });

it('reconciles the toolbar items on load and removal, ignoring a late initial sync', async () => {
  let finish!: (value: ReturnType<typeof ok>) => void;
  const late = new Promise<ReturnType<typeof ok>>(resolve => { finish = resolve; });
  global.fetch = jest.fn().mockReturnValueOnce(late).mockResolvedValue(ok());
  render(<><WishlistSync /><WishlistPage /></>);
  await screen.findByText('Mug');
  expect(useWishlistStore.getState().items).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Mug' }));
  await waitFor(() => expect(screen.queryByText('Mug')).toBeNull());
  finish(ok());
  await late;
  await Promise.resolve();
  expect(useWishlistStore.getState().items.map(row => row.id)).toEqual(['Bag']);
});

it('keeps failed wishes selected and clears the badge after a confirmed retry', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(ok()).mockResolvedValueOnce({ ok: false }).mockResolvedValue(ok());
  render(<WishlistPage />);
  await screen.findByText('Bag');
  fireEvent.click(screen.getByText('selectAllForRemoval'));
  for (const attempt of [1, 2]) {
    fireEvent.click(screen.getByRole('button', { name: /removeSelected/ }));
    fireEvent.click(screen.getByText('confirm'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(useWishlistStore.getState().items).toHaveLength(attempt === 1 ? 2 : 0);
  }
  expect(global.fetch).toHaveBeenLastCalledWith('/api/wishlist', expect.objectContaining({
    method: 'DELETE', body: JSON.stringify({ ids: ['Mug', 'Bag'] }),
  }));
  expect(screen.getByText('wishlist.emptyTitle')).toBeTruthy();
});
