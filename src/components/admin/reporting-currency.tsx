'use client';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { useEffect, useEffectEvent, useState } from 'react';
import { usePageRead } from './page-refresh';
import { ArrowLeftRight } from 'lucide-react';
import { LedgerRow } from './ledger-row';
import { UtcTime } from '@/components/ui/utc-time';
import type { CommerceReport } from '@/lib/server/commerce-report';
import {
  fromStripeMinorUnits,
  SUPPORTED_CURRENCIES,
} from '@/lib/payments/stripe-transition';
import { formatCurrency } from '@/lib/currency';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
type Report = NonNullable<CommerceReport['reporting']>;
const money = (n: number | null, c: string) =>
  n === null
    ? '未覆盖'
    : `${c} ${n < 0 ? '-' : ''}${formatCurrency(fromStripeMinorUnits(Math.abs(n), c), c)}`;
function download(r: Report) {
  const a = document.createElement('a');
  a.download = `ledger-${r.target}.json`;
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function ReportingCurrency({
  from,
  to,
}: Pick<CommerceReport, 'from' | 'to'>) {
  const [request, query] = useState<{ target: string; timeZone: string }>();
  const [result, setResult] = useState<{ url: string; report?: Report }>();
  const [saving, wait] = useState(false);
  const [notice, say] = useState('');
  const [target, currency] = useState('USD');
  const [timeZone, zone] = useState('UTC');
  const [day, filter] = useState('');
  const url =
    request &&
    '/api/admin/analytics?' +
      new URLSearchParams({
        from,
        to,
        reportCurrency: request.target,
        timeZone: request.timeZone,
      });
  const busy = saving || Boolean(url && result?.url !== url);
  const data = result?.url === url ? result?.report : undefined;
  // Use the updated interval returned by the parent, not the old interval at
  // click time. Only this read participates; registering a rate stays explicit.
  const track = usePageRead();
  const trackReport = useEffectEvent((read: Promise<void>) => track(read));
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const { signal } = controller;
    const read = fetch(url, { signal })
      .then(async r => {
        if (!r.ok) throw Error();
        const report = (await r.json()).data?.commerce?.reporting;
        if (!report) throw Error();
        if (!signal.aborted) setResult({ url, report });
      })
      .catch(() => {
        if (!signal.aborted) setResult({ url });
      });
    trackReport(read);
    return () => controller.abort();
  }, [url, request]);
  async function load(form?: FormData) {
    if (busy) return;
    wait(true);
    say('');
    query(undefined);
    setResult(undefined);
    filter('');
    try {
      if (form) {
        const r = await fetch('/api/admin/reporting-rates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...Object.fromEntries(form),
            target,
            timeZone,
            approved: form.has('approved'),
          }),
        });
        const d = await r.json();
        if (!r.ok) return say(d.error);
        say('已冻结 ' + d.id);
      }
      query({ target, timeZone });
    } catch {
      say('请刷新核对报表范围、时区和汇率记录');
    } finally {
      wait(false);
    }
  }
  const groups = data?.groups.filter(g => !day || g.day === day) ?? [];
  const rows = groups.flatMap(g => g.entries);
  const covered = rows.filter(r => r.converted !== null);
  const net = covered.length
    ? covered.reduce(
        (sum, r) => sum + (r.type === 'payment' ? 1 : -1) * r.converted!,
        0,
      )
    : null;
  const view = data && {
    ...data,
    groups,
    day: day || null,
    total: rows.length,
    covered: covered.length,
    net,
  };
  return (
    <details
      className="px-3 py-1 text-sm open:pb-4 sm:px-4"
      data-testid="reporting"
    >
      <summary className="flex items-center gap-2 font-semibold">
        <ArrowLeftRight
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0"
        />
        市场流水与报表币折算
      </summary>
      <p className="text-muted-foreground my-3 leading-relaxed">
        沿用上方 UTC
        区间，按所选时区的事件日分组。仅使用核准的直接历史率，每笔按目标币最小单位四舍五入。仅供经营分析，非结算或法定账。
      </p>
      <fieldset
        className="flex min-w-0 flex-wrap items-end gap-3 [&>label]:grid [&>label]:min-w-0 [&>label]:gap-1.5"
        disabled={busy}
      >
        <label>
          报表币
          <select
            className="block rounded border p-2"
            value={target}
            onChange={e => {
              currency(e.target.value);
              query(undefined);
              say('');
            }}
          >
            {Object.keys(SUPPORTED_CURRENCIES).map(c => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          事件时区
          <Input
            list="ledger-zones"
            value={timeZone}
            onChange={e => {
              zone(e.target.value);
              query(undefined);
              say('');
            }}
          />
        </label>
        <datalist id="ledger-zones">
          {[
            'UTC',
            'Asia/Shanghai',
            'America/New_York',
            'America/Los_Angeles',
            'Europe/Berlin',
          ].map(z => (
            <option key={z}>{z}</option>
          ))}
        </datalist>
        <Button onClick={() => load()}>核对折算</Button>
      </fieldset>
      <details className="mt-4 border-t">
        <summary>登记已核准的历史汇率</summary>
        <form
          onSubmit={e => {
            e.preventDefault();
            void load(new FormData(e.currentTarget));
          }}
          key={target + timeZone}
        >
          <fieldset
            disabled={busy}
            className="grid min-w-0 max-w-3xl gap-3 py-3 sm:grid-cols-2"
          >
            <label>
              原币代码
              <Input name="base" pattern="[A-Z]{3}" required />
            </label>
            <label>
              当地生效日
              <Input name="day" type="date" required />
            </label>
            <label>
              每单位原币对应 {target}
              <Input name="rate" required />
            </label>
            <label>
              核准依据
              <Input name="source" required />
            </label>
            <label>
              <input type="checkbox" name="approved" required />{' '}
              确认该时区与日期的直接率已批准，冻结后不可覆盖
            </label>
            <Button type="submit">冻结历史率</Button>
          </fieldset>
        </form>
      </details>
      <p role="status">{notice}</p>
      {url && result?.url === url && !data && (
        <p role="alert">请刷新核对报表范围、时区和汇率记录</p>
      )}
      {busy && !view && (
        <LoadingRegion className="space-y-3">
          <Skeleton className="h-10 w-60" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-10 w-36" />
        </LoadingRegion>
      )}
      {view && (
        <div className="space-y-3">
          <label>
            查看事件日
            <select
              className="ml-2 rounded border p-2"
              value={day}
              onChange={e => filter(e.target.value)}
            >
              <option value="">全部</option>
              {[...new Set(data.groups.map(g => g.day))].map(d => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <p>
            覆盖 {view.covered}/{view.total} · 已覆盖净收{' '}
            {money(view.net, target)}
          </p>
          <Button variant="outline" onClick={() => download(view)}>
            导出当前明细 JSON
          </Button>
          {groups.map(g => (
            <details
              key={JSON.stringify([g.day, g.market, g.currency])}
              className="border-t pt-2"
            >
              <summary>
                {g.day} · {g.country ?? g.market ?? '旧单无市场'} · 原币净收{' '}
                {money(g.net, g.currency)} · 折算 {money(g.coveredNet, target)}
              </summary>
              <p className="text-muted-foreground mb-3 leading-relaxed [overflow-wrap:anywhere]">
                收款 {money(g.received, g.currency)} / 退款{' '}
                {money(g.refunded, g.currency)} · 未覆盖收款{' '}
                {money(g.uncoveredReceived, g.currency)} / 未覆盖退款{' '}
                {money(g.uncoveredRefunded, g.currency)}
              </p>
              <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
                {g.entries.map(e => (
                  <LedgerRow
                    key={e.type + e.id}
                    orderId={e.orderId}
                    orderNumber={e.orderNumber}
                    kind={e.type === 'payment' ? '收款' : '退款'}
                    amount={`${money(e.amount, g.currency)} → ${money(e.converted, target)}`}
                  >
                    {e.rate ?? '缺率'} {e.version} {e.source} ·{' '}
                    <UtcTime value={e.time} /> UTC
                  </LedgerRow>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </details>
  );
}
