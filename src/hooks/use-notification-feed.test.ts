import { act, renderHook, waitFor } from '@testing-library/react';
import { useNotificationFeed } from './use-notification-feed';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

it('ignores older responses after reopening and after a successful deletion', async () => {
  const pending: ((value: Response) => void)[] = [];
  global.fetch = jest.fn(
    () => new Promise<Response>(resolve => pending.push(resolve)),
  );
  const { result, unmount } = renderHook(() =>
    useNotificationFeed<string>('user'),
  );
  const respond = (index: number, data: string[]) =>
    pending[index]({
      ok: true,
      json: async () => ({ success: true, data, unreadCount: data.length }),
    } as Response);
  act(() => result.current.onOpenChange(true));
  await act(async () => respond(1, ['latest']));
  await act(async () => respond(0, ['stale']));
  await waitFor(() => expect(result.current.notifications).toEqual(['latest']));
  act(() => result.current.onOpenChange(false));
  expect(global.fetch).toHaveBeenCalledTimes(2);
  act(() => result.current.onOpenChange(true));
  act(() => result.current.updateNotifications(() => []));
  await act(async () => respond(2, ['deleted']));
  expect(result.current.notifications).toEqual([]);
  unmount();
});

it('distinguishes a failed admin feed from an empty refresh', async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({
      ok: false,
      json: async () => ({ success: false }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, notifications: [] }),
    });
  const { result } = renderHook(() => useNotificationFeed('admin'));
  await waitFor(() => expect(result.current.failed).toBe(true));
  act(() => result.current.onOpenChange(true));
  await waitFor(() => expect(result.current.failed).toBe(false));
  expect(result.current.notifications).toEqual([]);
});

it('keeps the last admin notifications when a refresh omits the list', async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, notifications: ['pending'] }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true }) });
  const { result } = renderHook(() => useNotificationFeed<string>('admin'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.onOpenChange(true));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.failed).toBe(true);
  expect(result.current.notifications).toEqual(['pending']);
});
