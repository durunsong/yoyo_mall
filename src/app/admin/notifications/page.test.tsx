import { fireEvent, render, screen, within } from '@testing-library/react';
import NotificationsPage from './page';

jest.mock('next/navigation', () => ({ useRouter: () => ({}) }));

it('switches admin notifications in place and keeps read state across tabs', async () => {
  const notification = {
    type: 'system',
    createdAt: '2026-01-01T10:00:00Z',
    message: '系统消息',
  };
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      success: true,
      notifications: [
        { ...notification, id: '1', title: '消息一', read: true },
        { ...notification, id: '2', title: '消息二', read: false },
      ],
    }),
  });
  render(<NotificationsPage />);
  const list = await screen.findByRole('tablist', { name: '通知列表' });
  const select = (name: string) => {
    fireEvent.mouseDown(within(list).getByRole('tab', { name }), { button: 0 });
    return within(screen.getByRole('tabpanel', { name }));
  };
  const unread = select('未读');
  expect(unread.queryByText('消息一')).toBeNull();
  expect(unread.getByText('消息二')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '全部标记为已读' }));
  await unread.findByText('没有未读通知');
  fireEvent.click(unread.getByRole('button', { name: '查看全部通知' }));
  expect(document.activeElement).toBe(
    within(list).getByRole('tab', { name: '全部' }),
  );
  const all = within(screen.getByRole('tabpanel', { name: '全部' }));
  expect(all.getByText('消息一')).toBeTruthy();
  expect(all.getByText('消息二')).toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

it('offers a retry rather than claiming there are no notifications after an error', async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ success: false }) })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, notifications: [] }),
    });
  render(<NotificationsPage />);
  await screen.findByRole('alert');
  expect(screen.queryByText('暂无通知')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '重试' }));
  await screen.findByText('暂无通知');
});
