'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency } from '@/lib/currency';
import { fromStripeMinorUnits } from '@/lib/payments/stripe-transition';
export type ReturnView = {
  id: string;
  itemId: string;
  stage: string;
  kind: string;
  quantity: number;
  reason: string;
  review?: string;
  tracking?: string;
  disposition?: string;
  policy: string[];
  revision: number;
  refunds: { state: string; amountMinor: string; currency: string }[];
};
export type Policy = { terms: string[]; revision: number; locale: string };
type Details = {
  id: string;
  status: string;
  items: {
    id: string;
    displayName?: string | null;
    quantity: number;
    variant?: { sku?: string | null } | null;
  }[];
  returns?: ReturnView[];
  returnPolicies?: Policy[];
};
export function OrderReturns({
  order,
  admin = false,
  refresh,
}: {
  order: Details;
  admin?: boolean;
  refresh: () => Promise<void>;
}) {
  const { t, locale } = useStaticTranslations('orders');
  const [notice, say] = useState('');
  const [busy, wait] = useState(false);
  const [pending, remember] = useState<object>();
  const claims = order.returns ?? [];
  const policy = order.returnPolicies?.find(p => p.locale === locale);
  const label = (id: string) => {
    const item = order.items.find(i => i.id === id);
    return [item?.displayName || id, item?.variant?.sku]
      .filter(Boolean)
      .join(' · ');
  };
  if (!claims.length && (admin || order.status !== 'DELIVERED')) return null;
  async function send(payload: object) {
    if (busy) return;
    wait(true);
    say('');
    try {
      const r = await fetch(
        `/api/${admin ? 'admin/' : ''}orders/${order.id}/returns`,
        {
          method: admin ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      if (r.status >= 500) throw Error();
      remember(undefined);
      if (!r.ok)
        return say(admin ? '请核对政策与进度后刷新' : t('returns.conflict'));
      await refresh();
    } catch {
      remember(payload);
      say(admin ? '结果待核对' : t('returns.unknown'));
    } finally {
      wait(false);
    }
  }
  return (
    <section
      className="my-4 space-y-4 rounded-xl border p-5 text-sm"
      data-testid="returns"
    >
      <h2 className="text-base font-semibold">
        {admin ? '退换申请' : t('returns.title')}
      </h2>
      {!admin &&
        order.status === 'DELIVERED' &&
        (policy ? (
          <>
            <Link href="/returns" className="underline">
              {t('returns.policy')} v{policy.revision}
            </Link>
            {policy.terms.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
          </>
        ) : (
          <Link className="underline" href="/contact">
            {t('returns.manual')}
          </Link>
        ))}
      {!admin &&
        policy &&
        order.items.map(item => {
          const left =
            item.quantity -
            claims
              .filter(c => c.itemId === item.id && c.stage !== 'REJECTED')
              .reduce((n, c) => n + c.quantity, 0);
          if (left <= 0) return null;
          return (
            <form
              key={item.id}
              onSubmit={e => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void send({
                  id: crypto.randomUUID(),
                  itemId: item.id,
                  quantity: Number(f.get('quantity')),
                  reason: f.get('reason'),
                  kind: f.get('kind'),
                  locale,
                  revision: policy.revision,
                });
              }}
            >
              <fieldset
                disabled={busy || !!pending}
                className="grid min-w-0 max-w-3xl gap-3 sm:grid-cols-2"
              >
                <legend className="mb-2 font-medium">
                  {label(item.id)} × {left}
                </legend>
                <label>
                  {t('returns.kind')}
                  <select
                    name="kind"
                    className="block w-full rounded border p-2"
                  >
                    <option value="RETURN">{t('returns.RETURN')}</option>
                    <option value="EXCHANGE">{t('returns.EXCHANGE')}</option>
                  </select>
                </label>
                <label>
                  {t('returns.quantity')}
                  <Input
                    type="number"
                    className="max-w-40"
                    min="1"
                    max={left}
                    required
                    defaultValue="1"
                    name="quantity"
                  />
                </label>
                <label className="col-span-full">
                  {t('returns.reason')}
                  <Input required maxLength={500} name="reason" />
                </label>
                <Button type="submit">{t('returns.apply')}</Button>
              </fieldset>
            </form>
          );
        })}
      {claims.map(c => (
        <article key={c.id} className="space-y-2 border-t pt-3 break-words">
          <strong>
            {label(c.itemId)} × {c.quantity} · {t(`returns.${c.kind}`)} ·{' '}
            {t(`returns.${c.stage}`)}
          </strong>
          <p>{c.reason}</p>
          <p>
            {c.review} {c.tracking}
          </p>
          {c.refunds.map((r, i) => (
            <p key={i}>
              {t(`returns.${r.state}`)} · {r.currency}{' '}
              {formatCurrency(
                fromStripeMinorUnits(Number(r.amountMinor), r.currency),
                r.currency,
              )}
            </p>
          ))}
          {admin && (
            <>
              <p>
                {c.id} · v{c.revision} · {c.policy.join(' / ')}
              </p>
              <p>{c.disposition}</p>
              {['REQUESTED', 'APPROVED', 'RECEIVED'].includes(c.stage) && (
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    void send({
                      id: c.id,
                      note: new FormData(e.currentTarget).get('note'),
                      action: (
                        e.nativeEvent as SubmitEvent
                      ).submitter?.getAttribute('value'),
                    });
                  }}
                  key={c.stage}
                >
                  <fieldset
                    className="flex flex-wrap items-end gap-2"
                    disabled={busy || !!pending}
                  >
                    <label>
                      {c.stage === 'REQUESTED'
                        ? '审核说明（客户可见）'
                        : c.stage === 'APPROVED'
                          ? '退件承运商及单号'
                          : '库存处置记录（不自动入库）'}
                      <Input name="note" required maxLength={500} />
                    </label>
                    {c.stage === 'REQUESTED' ? (
                      <>
                        <Button type="submit" value="APPROVED">
                          同意申请
                        </Button>
                        <Button
                          type="submit"
                          variant="outline"
                          value="REJECTED"
                        >
                          拒绝申请
                        </Button>
                      </>
                    ) : c.stage === 'APPROVED' ? (
                      <Button type="submit" value="RECEIVED">
                        登记已收退件
                      </Button>
                    ) : (
                      <Button type="submit" value="DISPOSED">
                        记录处置
                      </Button>
                    )}
                  </fieldset>
                </form>
              )}
            </>
          )}
        </article>
      ))}
      <p role="status">{notice}</p>
      {pending && (
        <Button disabled={busy} onClick={() => send(pending)}>
          {admin ? '同号重试' : t('returns.retry')}
        </Button>
      )}
    </section>
  );
}
