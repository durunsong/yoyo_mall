import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminEmailPage from './page';

it('waits for both email datasets, allows retry and keeps edits on refresh', async () => {
  const original = global.fetch;
  const campaigns = { offers: [], groups: [], rows: [] };
  const history = { data: { logs: [] } };
  const response = (body: unknown) => ({ ok: true, json: async () => body });
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce(response(campaigns))
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce(response(campaigns))
    .mockResolvedValueOnce(response(history))
    .mockResolvedValueOnce(response(campaigns))
    .mockResolvedValueOnce(response(history));
  try {
    render(<AdminEmailPage />);
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(
      screen.getByRole('status').querySelector('.skeleton-wave'),
    ).not.toBeNull();
    const alert = await screen.findByRole('alert');
    fireEvent.click(alert.querySelector('button')!);
    const subject = await screen.findByLabelText(
      /主题 · zh-CN|Subject · zh-CN/,
    );
    fireEvent.change(subject, { target: { value: 'Draft' } });
    const refresh = screen.getByRole('button', { name: /刷新记录|Reload log/ });
    fireEvent.click(refresh);
    expect(screen.getByDisplayValue('Draft')).toBe(subject);
    await waitFor(() => expect(refresh.hasAttribute('disabled')).toBe(false));
    expect(screen.getByDisplayValue('Draft')).toBe(subject);
  } finally {
    global.fetch = original;
  }
});
