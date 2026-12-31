import { fireEvent, render, screen } from '@testing-library/react';
import { ExchangeRates } from './exchange-rates';

it('does not claim there are no versions when the read after publishing fails', async () => {
  const original = global.fetch;
  const read = {
    ok: true,
    json: async () => ({ versions: [], refresh: [], availableSource: null }),
  };
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce(read)
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ version: { revision: 1 } }),
    })
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce(read);
  try {
    render(<ExchangeRates />);
    await screen.findByText('该货币对暂无版本记录');
    fireEvent.change(screen.getByLabelText('生效时间'), {
      target: { value: '2030-01-01T00:00' },
    });
    fireEvent.change(screen.getByLabelText('截止时间'), {
      target: { value: '2030-01-02T00:00' },
    });
    fireEvent.change(screen.getByLabelText(/舍入方式/), {
      target: { value: 'HALF_UP' },
    });
    fireEvent.click(screen.getByRole('button', { name: '发布汇率 v1' }));
    await screen.findByText('无法确认结果，请重新加载后核对版本。');
    expect(screen.queryByText('该货币对暂无版本记录')).toBeNull();
    expect(
      screen.getByRole('button', { name: '发布汇率 v1' }).matches(':disabled'),
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '重新加载汇率' }));
    await screen.findByText('该货币对暂无版本记录');
    expect(global.fetch).toHaveBeenCalledTimes(4);
  } finally {
    global.fetch = original;
  }
});
