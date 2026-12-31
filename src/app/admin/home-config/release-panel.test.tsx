import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReleasePanel } from './release-panel';

jest.mock('@/components/home/home-page-client', () => ({
  HomePageClient: () => null,
}));

it('does not return to the initial skeleton when saving after a read failure', async () => {
  const original = global.fetch;
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: '保存失败' }),
    });
  try {
    render(
      <ReleasePanel
        scheduled
        modules={[]}
        load={jest.fn()}
        start={jest.fn()}
      />,
    );
    await screen.findByText('读取版本失败，请刷新重试');
    const start = screen.getByLabelText('开始 UTC');
    fireEvent.change(start, { target: { value: '2030-01-01T00:00' } });
    fireEvent.change(screen.getByLabelText('结束 UTC'), {
      target: { value: '2030-01-02T00:00' },
    });
    fireEvent.click(screen.getByText('保存新草稿'));
    expect(start.isConnected).toBe(true);
    await screen.findByText('保存失败');
  } finally {
    global.fetch = original;
  }
});
