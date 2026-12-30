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
  currency,
  couponCode,
  initialCountry = '',
  onCountryChange,
}: {
  items: Item[];
  currency?: string;
  couponCode?: string;
  initialCountry?: string;
  onCountryChange?: (country: string) => void;
}) {
  const { t } = useStaticTranslations('checkout');
  const [country, setCountry] = useState(initialCountry);
  const [reload, setReload] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [answer, setAnswer] = useState<{
    body: string;
    estimate?: Totals;
    error?: string;
    preview?: {
      currency: string;
      discountAmount: number;
      coupon: { type: string };
    };
  }>();
  const body = JSON.stringify({
    country,
    currency,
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
      .then(r => {
        if (!r.ok) throw new Error('Delivery unavailable');
        return r.json();
      })
      .then(data => {
        if (controller.signal.aborted) return;
        setDestinations(data.destinations ?? []);
        setUnavailable(!data.destinations?.length);
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      });
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    if (!country && !couponCode) return;
    const controller = new AbortController();
    fetch(country ? '/api/orders/estimate' : '/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: country ? body : JSON.stringify({ code: couponCode }),
      signal: controller.signal,
    })
      .then(r => r.json())
      .then(({ estimate, error, data }) => {
        if (!controller.signal.aborted)
          setAnswer({ body, estimate, error, preview: data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setAnswer({ body });
      });
    return () => controller.abort();
  }, [body, country, couponCode, reload]);
  const current = answer?.body === body ? answer : undefined;
  const estimate = current?.estimate;
  const error = current?.error;
  const preview = current?.preview;
  const paused = unavailable || error === 'CHECKOUT_PAUSED';
  return (
    <div className="space-y-2 text-sm">
      {paused ? (
        <div role="status">
          <p>{t('shipping.paused')}</p>
          <button type="button" className="underline" onClick={() => setReload(n => n + 1)}>
            {t('result.retry')}
          </button>
        </div>
      ) : (
        <label className="block">
          {t('quote.estimate')}
          <select
            className="mt-2 block w-full rounded-md border p-2"
            value={country}
            onChange={event => {
              setCountry(event.target.value);
              onCountryChange?.(event.target.value);
            }}
          >
            <option value="">{t('shipping.choose')}</option>
            {destinations.map(row => (
              <option key={row.countryCode} value={row.countryCode}>
                {row.countryName}
              </option>
            ))}
          </select>
        </label>
      )}
      <div role="status">
        {(country ? !paused : couponCode && error !== 'CHECKOUT_PAUSED') &&
          (!current ? (
            t('actions.processing')
          ) : error === 'COUPON_MIN_AMOUNT' ? (
            t('quote.minimum')
          ) : error === 'COUPON_LIMIT_REACHED' ? (
            t('quote.exhausted')
          ) : error?.includes('COUPON') ? (
            t('quote.invalid')
          ) : !country && preview ? (
            preview.coupon.type === 'FREE_SHIPPING' ? (
              t('quote.estimate')
            ) : (
              <p>
                {t('summary.discount')}{' '}
                {formatCurrency(-preview.discountAmount, preview.currency)}
              </p>
            )
          ) : estimate ? (
            <>
              <p>{estimate.delivery}</p>
              <QuoteBreakdown totals={estimate} />
            </>
          ) : (
            t('shipping.unsupported')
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
