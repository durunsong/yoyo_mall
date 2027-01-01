'use client';
import { FormFields } from '@/components/admin/admin-skeleton';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { useEffect, useState } from 'react';
import { usePageRead } from './page-refresh';
import { ArrowUpRight, ChartNoAxesColumn } from 'lucide-react';
import { LedgerRow } from './ledger-row';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/hooks/use-i18n';
import { formatCurrency } from '@/lib/currency';
import { fromStripeMinorUnits } from '@/lib/payments/stripe-transition';
import type { conversionReport } from '@/lib/server/market-conversion';
type Report = Awaited<ReturnType<typeof conversionReport>>;
const events = {
  exposure: '曝光',
  detail: '查看详情',
  variant: '选择规格',
  add: '加购',
  checkout: '结算',
  quote: '确认报价',
  purchase: '购买',
  refund: '退款',
};
const percent = (n: number | null) =>
  n === null ? '—' : (100 * n).toFixed(1) + '%';
const money = (n: number, c: string) =>
  (n < 0 ? '-' : '') + formatCurrency(fromStripeMinorUnits(Math.abs(n), c), c);
export function MarketConversion({ from, to }: { from: string; to: string }) {
  const [report, set] = useState<Report>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const [request, remember] = useState<URLSearchParams>();
  const [query, setQuery] = useState('');
  const [open, toggle] = useState(false);
  const { locale } = useI18n();
  const t = (zh: string, en: string) => (locale === 'zh-CN' ? zh : en);
  const labels = {
    market: t('市场', 'Market'),
    currency: t('交易币', 'Currency'),
    locale: t('语言', 'Language'),
    device: t('设备', 'Device'),
    source: t('来源', 'Source'),
    campaign: t('活动', 'Offer'),
  };
  const filters: Record<string, string> = {
    ...labels,
    productId: '商品编号',
    from: '开始时间（UTC）',
    to: '结束时间（UTC）',
  };
  const kinds = {
    zero: t('零结果', 'No results'),
    lane: t('无配送线路', 'No lane'),
    price: t('商品缺价', 'Missing price'),
    return: t('待审核退换', 'Return review'),
  };
  function run(form?: FormData) {
    if (busy) return;
    wait(true);
    fail(false);
    const search = new URLSearchParams({ from, to, conversion: '1' });
    if (form)
      for (const [k, v] of form.entries()) {
        if (v) search.set(k, String(v));
      }
    remember(search);
  }
  const track = usePageRead();
  useEffect(() => {
    if (!open || !request) return;
    const controller = new AbortController();
    const { signal } = controller;
    const read = fetch('/api/admin/analytics?' + request, { signal })
      .then(async r => {
        if (!r.ok) throw Error();
        const result = await r.json();
        if (signal.aborted) return;
        fail(false);
        setQuery(request.toString());
        set(result.data);
      })
      .catch(() => {
        if (signal.aborted) return;
        fail(true);
        set(undefined);
      })
      .finally(() => {
        if (!signal.aborted) wait(false);
      });
    track(read);
    return () => controller.abort();
  }, [open, request, track]);
  return (
    <section
      data-testid="conversion"
      className="space-y-3 px-3 py-1 text-sm sm:px-4"
    >
      <button
        type="button"
        className="disclosure-trigger flex w-full items-center gap-2 font-semibold"
        aria-expanded={open}
        onClick={() => {
          toggle(!open);
          if (!open && !request) run();
        }}
      >
        <ChartNoAxesColumn
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0"
        />
        {t('市场转化与异常', 'Market conversion and issues')}
      </button>
      {open && (
        <>
          <p className="text-muted-foreground leading-relaxed">
            {t(
              '时间范围按 UTC 计算，含开始时间，不含结束时间。同一市场和币种内按事件键去重。加购率为先看同商品再加购的访问数 / 查看访问数；完成率为已支付尝试 / 结算尝试。— 表示无分母。',
              'UTC [from,to). Event keys deduplicate within a market and currency. Add rate: visits adding a viewed product / detail visits. Completion: paid attempts / checkout attempts. — means no denominator.',
            )}
          </p>
          <p className="text-muted-foreground leading-relaxed">
            {t(
              '活动指同标签页已同意跟踪后点击的有效活动，非广告归因。商品筛选展示命中订单的完整原币账、所选商品件数，不分摊退款。缺少来源单列。缺价与线路为当前快照，待审核按申请时间；无行为维度不作推断。',
              'Offers indicate consented clicks in this tab, not ad attribution. Product filters count selected units but show whole matching orders and refunds. Unknown sources are separate. Prices and lanes are current; pending returns use request time.',
            )}
          </p>
          {busy && (
            <LoadingRegion className="space-y-3">
              {!report && (
                <FormFields
                  count={9}
                  className="grid max-w-5xl gap-3 sm:grid-cols-3"
                />
              )}
              <Skeleton className="h-10 w-44" />
            </LoadingRegion>
          )}
          {error && (
            <Button onClick={() => remember(new URLSearchParams(request))}>
              {t('重试分析', 'Retry analysis')}
            </Button>
          )}
          {report && (
            <>
              <form
                onSubmit={e => {
                  e.preventDefault();
                  run(new FormData(e.currentTarget));
                }}
              >
                <fieldset
                  disabled={busy}
                  className="grid min-w-0 max-w-5xl gap-3 sm:grid-cols-3"
                >
                  {(Object.keys(labels) as (keyof typeof labels)[]).map(k => (
                    <label key={k}>
                      {labels[k]}
                      <select
                        className="block w-full rounded border p-2"
                        name={k}
                        defaultValue={request?.get(k) ?? ''}
                      >
                        <option value="">{t('全部', 'All')}</option>
                        {report.options[k].map(v => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <label>
                    {t('商品编号', 'Product ID')}
                    <Input
                      name="productId"
                      defaultValue={request?.get('productId') ?? ''}
                    />
                  </label>
                  <label>
                    UTC ≥
                    <Input
                      name="from"
                      defaultValue={request?.get('from') ?? from}
                    />
                  </label>
                  <label>
                    UTC &lt;
                    <Input name="to" defaultValue={request?.get('to') ?? to} />
                  </label>
                  <Button type="submit">
                    {t('应用分析筛选', 'Apply filters')}
                  </Button>
                </fieldset>
              </form>
              <div
                className="space-y-3 pb-3 [overflow-wrap:anywhere]"
                data-testid="conversion-results"
              >
                <p>
                  {[...new URLSearchParams(query)]
                    .filter(([k]) => k !== 'conversion')
                    .map(([k, v]) => `${filters[k] ?? k}：${v}`)
                    .join(' · ')}
                </p>
                {!report.tracking && (
                  <p>{t('行为跟踪已关闭', 'Tracking disabled')}</p>
                )}
                <p>
                  {t('搜索 / 零结果', 'Searches / misses')} {report.searches} /{' '}
                  {report.zero}
                </p>
                {!report.groups.length && (
                  <p>{t('暂无漏斗样本', 'No funnel sample')} —</p>
                )}
                {report.groups.map(g => (
                  <div className="border-t pt-2" key={g.market + g.currency}>
                    <strong>
                      {g.market} · {g.currency}
                    </strong>
                    <p>
                      {Object.entries(events)
                        .map(([key, name]) => `${name}：${g.counts[key] ?? 0}`)
                        .join(' · ')}
                    </p>
                    <p>
                      {t('加购率', 'Add rate')} {g.adds}/{g.views} ·{' '}
                      {percent(g.addRate)} / {t('完成率', 'Completion')}{' '}
                      {g.purchases}/{g.attempts} · {percent(g.completionRate)}
                    </p>
                  </div>
                ))}
                {report.disabled && <p>{t('账务已停用', 'Ledger disabled')}</p>}
                {report.ledger.map(g => (
                  <details key={g.market + g.currency} className="border-t">
                    <summary>
                      {g.market} · {g.currency} · {t('实收', 'Received')}{' '}
                      {money(g.received, g.currency)} · {t('已退', 'Refunded')}{' '}
                      {money(g.refunded, g.currency)} · {t('净收', 'Net')}{' '}
                      {money(g.received - g.refunded, g.currency)} · {g.orders}{' '}
                      {t('单', 'orders')} / {g.units} {t('件', 'units')} ·{' '}
                      {t('来源未知', 'Unknown source')} {g.unknownSource}
                    </summary>
                    <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
                      {g.rows.map((r, i) => (
                        <LedgerRow
                          key={i}
                          orderId={r.id}
                          orderNumber={r.number}
                          newTab
                          kind={
                            r.type === 'payment'
                              ? t('收款', 'Payment')
                              : t('退款', 'Refund')
                          }
                          amount={money(r.amount, g.currency)}
                        />
                      ))}
                    </ul>
                  </details>
                ))}
                {report.issues.length > 0 && (
                  <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
                    {report.issues.map((r, i) => (
                      <li key={i}>
                        <a
                          target="_blank"
                          rel="noreferrer"
                          href={r.href}
                          className="record-link"
                        >
                          <span>
                            {kinds[r.kind]} · {r.market} {r.currency} ·{' '}
                            {r.label}
                          </span>
                          <ArrowUpRight
                            aria-hidden="true"
                            className="text-muted-foreground size-4 shrink-0"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
