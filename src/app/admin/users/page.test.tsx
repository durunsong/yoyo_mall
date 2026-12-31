import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import UsersPage from './page';

jest.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

it('keeps audit inputs and search focus, ignoring late user results', async () => {
  const original = global.fetch;
  const result = (total: number) => ({
    ok: true,
    json: async () => ({
      success: true,
      data: { users: [], pagination: { page: 1, limit: 20, total } },
    }),
  });
  let finish!: (value: ReturnType<typeof result>) => void;
  const slow = new Promise<ReturnType<typeof result>>(resolve => {
    finish = resolve;
  });
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce(result(0))
    .mockReturnValueOnce(slow)
    .mockResolvedValueOnce(result(12));
  try {
    render(<UsersPage />);
    const audit = await screen.findByPlaceholderText('CNY/USD');
    fireEvent.change(audit, { target: { value: 'EUR/USD' } });
    const search = screen.getByPlaceholderText(/搜索用户/);
    search.focus();
    fireEvent.change(search, { target: { value: 'a' } });
    expect(document.activeElement === search).toBe(true);
    expect(
      screen.getByRole('status').querySelector('.skeleton-wave'),
    ).not.toBeNull();
    fireEvent.change(search, { target: { value: 'ab' } });
    await screen.findAllByText('12');
    await act(async () => finish(result(37)));
    expect(screen.queryAllByText('37')).toHaveLength(0);
    expect(screen.getByDisplayValue('EUR/USD')).toBe(audit);
  } finally {
    global.fetch = original;
  }
});
