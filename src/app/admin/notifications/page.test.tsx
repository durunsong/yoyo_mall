import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  const all = select('全部');
  expect(all.getByText('消息一')).toBeTruthy();
  expect(all.getByText('消息二')).toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

it('only shows the empty inbox after a successful read', async () => {
  const original = global.fetch;
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, json: async () => ({ success: false }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, notifications: [] }) });
  try {
    render(<NotificationsPage />);
    const alert = await screen.findByRole('alert');
    expect(screen.queryByText('暂无通知')).toBeNull();
    fireEvent.click(alert.querySelector('button')!);
    await screen.findByText('暂无通知');
    expect(screen.queryByRole('alert')).toBeNull();
  } finally {
    global.fetch = original;
  }
});

it('scopes selection to a tab and keeps rejected notifications after bulk deletion', async () => {
  const original = global.fetch;
  const ok = { ok: true, json: async () => ({ success: true }) };
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: true,
    json: async () => ({ success: true, notifications: [
      { id: 'a', title: '已读消息', read: true },
      { id: 'b', title: '未读消息', read: false },
    ] }),
  }).mockResolvedValueOnce(ok).mockResolvedValueOnce({ ok: false, json: async () => ({ success: false }) });
  try {
    render(<NotificationsPage />);
    fireEvent.click(await screen.findByText('全选当前通知'));
    fireEvent.mouseDown(screen.getByRole('tab', { name: '未读' }), { button: 0 });
    expect(screen.getByRole('checkbox', { name: '选择通知 未读消息' })).toHaveProperty('checked', false);
    fireEvent.mouseDown(screen.getByRole('tab', { name: '全部' }), { button: 0 });
    fireEvent.click(screen.getByText('全选当前通知'));
    fireEvent.click(screen.getByRole('button', { name: /批量删除/ }));
    expect(global.fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('确认删除'));
    await screen.findByText('未读消息');
    await waitFor(() => expect(screen.queryByText('已读消息')).toBeNull());
    expect(screen.getByText('未读消息')).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledTimes(3);
  } finally {
    global.fetch = original;
  }
});
