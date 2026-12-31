import { CalendarDays, CircleAlert, Inbox } from 'lucide-react';
import { MarketConversion } from './market-conversion';
import { ReportingCurrency } from './reporting-currency';
import { LedgerRow } from './ledger-row';
import { UtcTime } from '@/components/ui/utc-time';
import { formatCurrency } from '@/lib/currency';
import { fromStripeMinorUnits } from '@/lib/payments/stripe-transition';
import type { CommerceReport } from '@/lib/server/commerce-report';

export function CommercePanel({ report }: { report: CommerceReport }) {
  if (!report || report.disabled) return <p role="status">原币核对已停用</p>;
  return (
    <section aria-label="原币核对" className="min-w-0 space-y-4">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">原币核对</h2>
          <div className="text-muted-foreground flex items-start gap-2 text-xs leading-5">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              UTC
            </span>
            <span className="flex flex-col gap-x-1 sm:flex-row">
              <span>
                从 <UtcTime value={report.from} />
                （含）
              </span>
              <span>
                至 <UtcTime value={report.to} />
                （不含）
              </span>
            </span>
          </div>
        </div>
        <p className="text-muted-foreground text-sm leading-relaxed">
          按成功时间入账。销量按收款订单统计，不按退款金额推算退货；履约为这些订单的当前进度。
        </p>
      </header>
      {report.unverified > 0 && (
        <details className="bg-card overflow-hidden rounded-xl border">
          <summary className="rounded-none bg-amber-50/80 px-4 py-3 pe-10 text-sm text-amber-950 hover:bg-amber-50 dark:bg-amber-400/10 dark:text-amber-100 dark:hover:bg-amber-400/15">
            <span className="flex items-start gap-2.5">
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
              />
              <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <strong className="font-semibold tabular-nums">
                  全库共 {report.unverified} 项待核对
                </strong>
                <span className="font-normal text-amber-900/90 dark:text-amber-200">
                  时间缺失或凭据不一致，相关金额未计入。
                </span>
              </span>
            </span>
          </summary>
          <ul className="max-h-64 divide-y overflow-y-auto border-t">
            {report.exceptions.map((row, index) => (
              <LedgerRow
                key={index}
                orderId={row.orderId}
                orderNumber={row.orderNumber}
                kind={row.kind === 'payment' ? '收款' : '退款'}
              />
            ))}
          </ul>
        </details>
      )}
      {!report.groups.length ? (
        <p className="text-muted-foreground flex items-center justify-center gap-2 py-4 text-sm">
          <Inbox aria-hidden="true" className="size-4 shrink-0" />
          区间内暂无已核实资金流水
        </p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2 [&>article:only-child]:col-span-full">
          {report.groups.map(g => {
            const money = (minor: number) =>
              (minor < 0 ? '−' : '') +
              formatCurrency(
                fromStripeMinorUnits(Math.abs(minor), g.currency),
                g.currency,
              );
            return (
              <article
                className="bg-card @container min-w-0 rounded-xl border p-4 sm:p-5"
                key={g.currency}
              >
                <h3 className="text-lg font-semibold">{g.currency}</h3>
                <dl className="my-4 grid gap-2 tabular-nums @sm:grid-cols-3">
                  {[
                    ['实收', money(g.received)],
                    ['成功退款', money(g.refunded)],
                    ['净收', money(g.net)],
                  ].map(([name, value]) => (
                    <div
                      className="flex flex-wrap items-baseline justify-between gap-x-2 @sm:block"
                      key={name}
                    >
                      <dt className="text-muted-foreground text-sm">{name}</dt>
                      <dd className="text-lg font-semibold [overflow-wrap:anywhere]">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  成交 {g.orders} 单 · {g.units} 件 · 已发货 {g.shipped} 单 ·
                  已送达 {g.delivered} 单
                </p>
                <details className="mt-4 border-t pt-1 text-sm">
                  <summary>有效销量与流水明细</summary>
                  {g.products.map(p => (
                    <p
                      key={p.id}
                      className="flex flex-wrap justify-between gap-x-2 py-1.5 [overflow-wrap:anywhere]"
                    >
                      <span>{p.name}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {p.units} 件 / {p.orders} 单
                      </span>
                    </p>
                  ))}
                  <ul className="mt-2 max-h-96 divide-y overflow-y-auto rounded-lg border">
                    {g.entries.map(row => (
                      <LedgerRow
                        key={row.type + row.id}
                        orderId={row.orderId}
                        orderNumber={row.orderNumber}
                        kind={row.type === 'payment' ? '实收' : '退款'}
                        amount={money(row.amount)}
                      >
                        <UtcTime value={row.time} /> UTC · {row.id}
                      </LedgerRow>
                    ))}
                  </ul>
                </details>
              </article>
            );
          })}
        </div>
      )}
      <div className="bg-card divide-y rounded-xl border">
        <MarketConversion
          key={'f' + report.from + report.to}
          from={report.from}
          to={report.to}
        />
        <ReportingCurrency
          key={report.from + report.to}
          from={report.from}
          to={report.to}
        />
      </div>
    </section>
  );
}
