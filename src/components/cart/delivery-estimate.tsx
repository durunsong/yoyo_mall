'use client';

import { useEffect, useState } from 'react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCurrency } from '@/lib/currency';
import type { Destination } from '@/lib/shipping-address';
import type { calculateCheckoutTotals } from '@/lib/pricing';

type Totals = ReturnType<typeof calculateCheckoutTotals> & {
  delivery: string;
  currency: string;
};
type Item = { productId: string; variantId?: string; quantity: number };
export function DeliveryEstimate({
  items,
  couponCode,
}: {
  items: Item[];
  couponCode?: string;
}) {
  const { t } = useStaticTranslations('checkout');
  const [country, setCountry] = useState('');
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [answer, setAnswer] = useState<{ body: string; estimate?: Totals }>();
  const body = JSON.stringify({
    country,
    items: items.map(({ productId, variantId, quantity }) => ({
      productId,
      variantId,
      quantity,
    })),
    couponCode,
  });
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/orders/estimate', { signal: controller.signal })
      .then(r => r.json())
      .then(data => {
        if (!controller.signal.aborted)
          setDestinations(data.destinations ?? []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!country) return;
    const controller = new AbortController();
    fetch('/api/orders/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: controller.signal,
    })
      .then(r => r.json())
      .then(({ estimate }) => {
        if (!controller.signal.aborted) setAnswer({ body, estimate });
      })
      .catch(() => {
        if (!controller.signal.aborted) setAnswer({ body });
      });
    return () => controller.abort();
  }, [body, country]);
  const estimate = answer?.body === body ? answer.estimate : undefined;
  return (
    <div className="space-y-2 text-sm">
      <label className="block">
        {t('quote.estimate')}
        <select
          className="mt-2 block w-full rounded-md border p-2"
          value={country}
          onChange={event => setCountry(event.target.value)}
        >
          <option value="">{t('shipping.choose')}</option>
          {destinations.map(row => (
            <option key={row.countryCode} value={row.countryCode}>
              {row.countryName}
            </option>
          ))}
        </select>
      </label>
      <div role="status">
        {country &&
          (!estimate ? (
            answer?.body === body ? (
              t('shipping.unsupported')
            ) : (
              t('actions.processing')
            )
          ) : (
            <>
              <p>{estimate.delivery}</p>
              <QuoteBreakdown totals={estimate} />
            </>
          ))}
      </div>
    </div>
  );
}

export function QuoteBreakdown({ totals }: { totals: Totals }) {
  const { t } = useStaticTranslations('checkout');
  const rows = [
    [t('summary.subtotal'), totals.subtotal],
    [t('summary.shipping'), totals.shipping],
    [t('summary.tax'), totals.tax],
    [t('summary.duty'), totals.duty],
    [t('summary.insurance'), totals.insurance],
    [t('summary.discount'), -totals.discount],
    [t('summary.total'), totals.total],
  ] as const;
  return rows.map(([label, amount]) => (
    <div key={label} className="flex justify-between gap-4 last:font-semibold">
      <span>{label}</span>
      <span>{formatCurrency(amount || 0, totals.currency)}</span>
    </div>
  ));
}
