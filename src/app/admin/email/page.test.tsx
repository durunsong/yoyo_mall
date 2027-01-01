import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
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

it('投递记录显示中文状态，保留英文模板和语言标识', async () => {
  const original = global.fetch;
  const row = {
    id: 'offer',
    code: 'WINTER',
    subject: 'Winter sale',
    previews: [],
    issues: [],
    summary: [{ locale: 'en-US', total: 3, counts: { SENT: 2, UNKNOWN: 1 } }],
  };
  const log = {
    id: 'log',
    status: 'PARTIAL',
    createdAt: '2026-12-01',
    createdBy: {},
  };
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ offers: [], groups: [], rows: [row] }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { logs: [log] } }),
    });
  try {
    render(
      <StorefrontContext.Provider value={{ locale: 'zh-CN', dictionaries: {} }}>
        <AdminEmailPage />
      </StorefrontContext.Provider>,
    );
    fireEvent.change(await screen.findByLabelText('审核与投递记录'), {
      target: { value: 'offer' },
    });
    expect(screen.getByText(/en-US · 3 · 已发送：2 · 待核对：1/)).toBeTruthy();
    expect(screen.getByText('部分成功')).toBeTruthy();
    expect(screen.getByText(/Winter sale/)).toBeTruthy();
  } finally {
    global.fetch = original;
  }
});
