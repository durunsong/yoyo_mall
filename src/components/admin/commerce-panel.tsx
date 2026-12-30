import { MarketConversion } from './market-conversion';
import { ReportingCurrency } from './reporting-currency';
import Link from 'next/link';
import { formatCurrency } from '@/lib/currency';
import { fromStripeMinorUnits } from '@/lib/payments/stripe-transition';
import type { CommerceReport } from '@/lib/server/commerce-report';
export function CommercePanel({ report }: { report: CommerceReport }) {
  if (!report || report.disabled) return <p role="status">原币核对已停用</p>;
  return (
    <section aria-label="原币核对" className="space-y-3">
      <h2 className="text-xl font-semibold">原币核对</h2>
      <p className="text-muted-foreground text-sm break-words">
        UTC · [{report.from}, {report.to}) ·
        按成功时间入账。销量按收款订单统计，不按退款金额推算退货；履约为这些订单的当前进度。
      </p>
      {report.unverified > 0 && (
        <details>
          <summary className="cursor-pointer">全库缺少时间或凭据不一致：{report.unverified} 项待核对，未计入对应金额。</summary>
          <ul className="max-h-56 overflow-auto">
            {report.exceptions.map((row,index) => <li key={index}>
              <Link className="underline" href={`/admin/orders/${row.orderId}`}>{row.orderNumber} · {row.kind === 'payment' ? '收款' : '退款'}</Link>
            </li>)}
          </ul>
        </details>
      )}
      {!report.groups.length && <p>区间内暂无已核实资金流水</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        {report.groups.map(g => {
          const money = (minor: number) =>
            (minor < 0 ? '−' : '') +
            formatCurrency(
              fromStripeMinorUnits(Math.abs(minor), g.currency),
              g.currency,
            );
          return (
            <article
              className="min-w-0 rounded-xl border bg-white p-5 shadow-sm"
              key={g.currency}
            >
              <h3 className="text-lg font-semibold">{g.currency}</h3>
              <dl className="my-4 grid grid-cols-3 gap-2 tabular-nums">
                {[
                  ['实收', money(g.received)],
                  ['成功退款', money(g.refunded)],
                  ['净收', money(g.net)],
                ].map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-muted-foreground text-sm">{name}</dt>
                    <dd className="text-lg font-semibold break-words">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <p>
                成交 {g.orders} 单 · {g.units} 件 · 已发货 {g.shipped} 单 ·
                已送达 {g.delivered} 单
              </p>
              <details className="mt-4 border-t pt-3 text-sm">
                <summary className="cursor-pointer">有效销量与流水明细</summary>
                {g.products.map(p => (
                  <p key={p.id} className="mt-2">
                    {p.name} · {p.units} 件 / {p.orders} 单
                  </p>
                ))}
                <ul className="mt-3 max-h-64 space-y-3 overflow-auto">
                  {g.entries.map(row => (
                    <li key={row.type + row.id} className="break-all">
                      <Link
                        className="underline"
                        href={`/admin/orders/${row.orderId}`}
                      >
                        {row.orderNumber}
                      </Link>{' '}
                      · {row.type === 'payment' ? '实收' : '退款'}{' '}
                      {money(row.amount)}
                      <p className="text-muted-foreground">
                        {row.time} · {row.id}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            </article>
          );
        })}
      </div>
      <MarketConversion key={'f'+report.from+report.to} from={report.from} to={report.to}/>
      <ReportingCurrency key={report.from+report.to} from={report.from} to={report.to}/>
    </section>
  );
}
