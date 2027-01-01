import { StorefrontContext } from '@/hooks/use-i18n';
import { ReportingCurrency } from './reporting-currency';
import { MarketConversion } from './market-conversion';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Workbench } from '@/app/admin/translations/workbench';
import { PromotionEditor } from '@/app/admin/promotions/promotion-editor';
import { AudienceEditor } from './audiences';
import { PageRefreshContext } from './page-refresh';
import type { Campaign } from '@/lib/promotion';

jest.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
const original = global.fetch;
afterEach(() => {
  global.fetch = original;
});
const response = (data: unknown) => ({ ok: true, json: async () => data });

test('分组刷新发现版本变化时不能用新版本提交旧草稿', async () => {
  const options = (revision: number) =>
    response({
      countries: [],
      groups: [{ id: 'test', name: `Group ${revision}`, revision, filter: {} }],
    });
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce(options(1))
    .mockResolvedValueOnce(options(2));
  const page = () => (
    <PageRefreshContext.Provider value={jest.fn()}>
      <AudienceEditor />
    </PageRefreshContext.Provider>
  );
  const { rerender } = render(page());
  fireEvent.change(await screen.findByLabelText(/已保存分组|Saved groups/), {
    target: { value: 'test' },
  });
  fireEvent.change(screen.getByLabelText(/分组名称|Group name/), {
    target: { value: 'Draft' },
  });
  rerender(page());
  await screen.findByRole('alert');
  expect(screen.getByDisplayValue('Draft')).toBeTruthy();
  expect(
    screen
      .getByRole('button', { name: /保存分组|Save group/ })
      .closest('fieldset')?.disabled,
  ).toBe(true);
  fireEvent.click(
    screen.getByRole('button', { name: /载入最新版|Load latest/ }),
  );
  expect(screen.getByLabelText(/分组名称|Group name/)).toHaveProperty(
    'value',
    'Group 2',
  );
});

test('手工译文草稿不能在刷新后自动沿用新版本号', async () => {
  let revision = '1';
  global.fetch = jest.fn(async (url: string) =>
    response(
      url.includes('/tasks')
        ? { enabled: false }
        : {
            rows: [
              {
                key: 'p',
                resource: 'product',
                field: 'name',
                revision,
                text: 'Source ' + revision,
              },
            ],
          },
    ),
  ) as jest.Mock;
  const page = () => (
    <PageRefreshContext.Provider value={jest.fn()}>
      <Workbench id="p" locale="en-US" />
    </PageRefreshContext.Provider>
  );
  const { rerender } = render(page());
  const field = await screen.findByRole('textbox');
  fireEvent.change(field, { target: { value: 'Draft' } });
  revision = '2';
  rerender(page());
  await screen.findByText(/Source 2/);
  expect(
    screen.getByRole('button', { name: /保存候选|Save candidate/ }),
  ).toHaveProperty('disabled', true);
  expect(field).toHaveProperty('value', 'Draft');
  fireEvent.click(
    screen.getByRole('button', { name: /载入最新版|Load latest/ }),
  );
  expect(field).toHaveProperty('value', 'Source 2');
});

test('营销活动更新后保留输入并阻止携带新版时间戳保存', () => {
  const copy = { title: 'Demo', description: 'Demo', tag: 'Demo' };
  const page = (day: number) => {
    const record: Campaign = {
      code: 'DEMO',
      isActive: true,
      marketId: 'market',
      currency: 'USD',
      startsAt: '2030-01-01T00:00:00Z',
      expiresAt: '2030-01-31T00:00:00Z',
      updatedAt: `2026-01-0${day}T00:00:00Z`,
      type: 'FIXED_AMOUNT',
      value: day,
      minimumAmount: 0,
      usageLimit: 10,
      promotion: { 'zh-CN': copy, 'en-US': copy, products: ['p'] },
    };
    return (
      <PromotionEditor
        ids={{ DEMO: 'test' }}
        products={[]}
        options={[]}
        records={[record]}
      />
    );
  };
  const { rerender } = render(page(1));
  fireEvent.change(screen.getByLabelText(/选择活动/), {
    target: { value: 'DEMO' },
  });
  fireEvent.change(screen.getByLabelText(/优惠值/), { target: { value: '5' } });
  rerender(page(2));
  expect(screen.getByRole('button', { name: '保存活动' })).toHaveProperty(
    'disabled',
    true,
  );
  expect(screen.getByLabelText(/优惠值/)).toHaveProperty('value', '5');
  fireEvent.click(screen.getByRole('button', { name: /载入最新版/ }));
  expect(screen.getByLabelText(/优惠值/)).toHaveProperty('value', '2');
});

test('刷新重新读取已展开的市场转化，并沿用已提交的筛选', async () => {
  const fetch = jest.fn().mockResolvedValue(
    response({
      data: {
        options: {
          market: [],
          currency: [],
          locale: [],
          device: [],
          source: [],
          campaign: [],
        },
        groups: [
          {
            market: 'DE',
            currency: 'EUR',
            counts: { add: 2, purchase: 1 },
            addRate: null,
            completionRate: null,
          },
        ],
        ledger: [],
        issues: [],
      },
    }),
  );
  global.fetch = fetch;
  const page = (to: string) => (
    <PageRefreshContext.Provider value={jest.fn()}>
      <StorefrontContext.Provider value={{ locale: 'zh-CN', dictionaries: {} }}>
        <MarketConversion from="2026-10-01" to={to} />
      </StorefrontContext.Provider>
    </PageRefreshContext.Provider>
  );
  const { rerender } = render(page('2026-11-01'));
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole('button', { name: /市场转化|Market conversion/ }),
  );
  const input = await screen.findByLabelText(/商品编号|Product ID/);
  fireEvent.change(input, { target: { value: 'SKU' } });
  fireEvent.click(
    screen.getByRole('button', { name: /应用分析筛选|Apply filters/ }),
  );
  await screen.findByText(/商品编号：SKU/);
  expect(screen.getByText(/加购：2.*购买：1/)).toBeTruthy();
  rerender(page('2026-11-02'));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
  expect(fetch.mock.calls[2][0]).toContain('productId=SKU');
  expect(screen.getByDisplayValue('SKU')).toBe(input);
});

test('报表随上级区间重读，只查询已选币种，不重放汇率登记', async () => {
  const fetch = jest
    .fn()
    .mockResolvedValue(
      response({ data: { commerce: { reporting: { groups: [] } } } }),
    );
  global.fetch = fetch;
  const track = jest.fn();
  const page = (to: string) => (
    <PageRefreshContext.Provider value={track}>
      <ReportingCurrency from="2026-10-01" to={to} />
    </PageRefreshContext.Provider>
  );
  const { rerender } = render(page('2026-11-01'));
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText(/报表币/), {
    target: { value: 'EUR' },
  });
  fireEvent.click(screen.getByText('核对折算'));
  await screen.findByText('导出当前明细 JSON');
  rerender(page('2026-11-02'));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(fetch.mock.calls[1][0]).toContain('reportCurrency=EUR');
  expect(fetch.mock.calls[1][0]).toContain('to=2026-11-02');
  expect(fetch.mock.calls[1][1]?.method).toBeUndefined();
  expect(track).toHaveBeenCalledTimes(2);
});
