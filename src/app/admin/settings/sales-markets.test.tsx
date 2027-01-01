import { fireEvent, render, screen } from '@testing-library/react';
import { SalesMarkets } from './sales-markets';

it('市场只显示中文操作，编辑市场语言不重置币种或禁售范围', async () => {
  const original = global.fetch;
  const live = {
    preferred: 'EUR',
    currencies: ['EUR', 'USD'],
    languages: ['en-US'],
    restrictedProducts: ['p1'],
    restrictedCategories: ['c1'],
  };
  const market = {
    id: 'de',
    countryCode: 'DE',
    countryName: '德国',
    currency: 'EUR',
    salesRevision: 4,
    zones: [],
    live,
  };
  const request = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ markets: [market], languages: ['zh-CN', 'en-US'] }),
  });
  global.fetch = request;
  try {
    render(<SalesMarkets />);
    await screen.findByRole('heading', { name: '销售市场' });
    expect(screen.queryByRole('button', { name: 'English' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'zh-CN' }));
    fireEvent.click(screen.getByRole('button', { name: '保存市场草稿' }));
    await screen.findByText('市场设置已更新');
    const [, init] = request.mock.calls.find(
      ([, init]) => init?.method === 'PUT',
    );
    expect(JSON.parse(init.body)).toEqual({
      id: 'de',
      revision: 4,
      action: 'draft',
      options: { ...live, languages: ['en-US', 'zh-CN'] },
    });
  } finally {
    global.fetch = original;
  }
});
