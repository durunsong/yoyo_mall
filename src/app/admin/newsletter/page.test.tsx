import React from 'react';
import { act } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@/components/admin/audiences', () => ({
  AudienceEditor: () => null,
}));

jest.mock('next-auth/react', () => ({
  useSession: () => ({ data: null }),
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/admin/newsletter',
}));

import NewsletterAdminPage from '@/app/admin/newsletter/page';

describe('NewsletterAdminPage', () => {
  it('links campaign creation to the working email composer', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          subscribers: [],
          stats: { total: 0, active: 0, pending: 0, unsubscribed: 0 },
        },
      }),
    }) as jest.Mock;
    render(React.createElement(NewsletterAdminPage));
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: '营销活动' }), {
        button: 0,
        ctrlKey: false,
      });
    });

    await waitFor(() => {
      const campaignAction = screen.getByRole('link', { name: /新建活动/ });
      expect(campaignAction.getAttribute('href')).toBe('/admin/email');
      expect(screen.queryByText('营销活动功能即将上线')).toBeNull();
    });
  });
});

it('separates a failed request from an empty subscriber list and retries', async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ success: false }) })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          subscribers: [],
          stats: { total: 0, active: 0, pending: 0, unsubscribed: 0 },
        },
      }),
    });
  render(<NewsletterAdminPage />);
  expect(screen.queryByText('暂无订阅者')).toBeNull();
  expect((await screen.findByRole('alert')).textContent).toContain(
    '订阅者加载失败',
  );
  expect(screen.queryByText('暂无订阅者')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '重试' }));
  await screen.findByText('暂无订阅者');
  expect(screen.queryByRole('table')).toBeNull();
});

it('clears both email and status without fetching again', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      success: true,
      data: {
        subscribers: [
          {
            id: '1',
            email: 'member@example.org',
            status: 'ACTIVE',
            subscribedAt: '2026-01-01',
          },
        ],
        stats: { total: 1, active: 1, pending: 0, unsubscribed: 0 },
      },
    }),
  });
  render(<NewsletterAdminPage />);
  await screen.findByText('member@example.org');
  fireEvent.change(screen.getByPlaceholderText('搜索邮箱...'), {
    target: { value: 'other' },
  });
  fireEvent.change(screen.getByLabelText('订阅状态'), {
    target: { value: 'PENDING' },
  });
  expect(screen.queryByText('暂无订阅者')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '清空筛选' }));
  expect(screen.getByText('member@example.org')).toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});
