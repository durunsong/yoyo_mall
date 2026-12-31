'use client';

import { useEffect, useState } from 'react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCurrency } from '@/lib/currency';
import type { Destination } from '@/lib/shipping-address';
import { destinationLabel } from '@/lib/destination-label';
import type { calculateCheckoutTotals } from '@/lib/pricing';

export type Totals = ReturnType<typeof calculateCheckoutTotals> & {
  policy?: {
    country: string;
    currency: string;
    revision: number;
    taxRate: string;
    dutyRate: string;
    insuranceRate: string;
    threshold: string | null;
    thresholdCurrency: string;
  };
  lane?: Lane;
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
  const { t, locale } = useStaticTranslations('checkout');
  const [postalCode, setPostal] = useState('');
  const [country, setCountry] = useState(initialCountry);
  const [reload, setReload] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [answer, setAnswer] = useState<{
    body: string;
    estimate?: Totals;
    reason?: string;
    error?: string;
    preview?: {
      currency: string;
      discountAmount: number;
      coupon: { type: string };
    };
  }>();
  const body = JSON.stringify({
    country,
    postalCode,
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
      .then(({ estimate, reason, error, data }) => {
        if (!controller.signal.aborted)
          setAnswer({ body, estimate, reason, error, preview: data });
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
    <div className="max-w-md space-y-2 text-sm">
      {paused ? (
        <div role="status">
          <p>{t('shipping.paused')}</p>
          <button
            type="button"
            className="underline"
            onClick={() => setReload(n => n + 1)}
          >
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
              setPostal('');
              setCountry(event.target.value);
              onCountryChange?.(event.target.value);
            }}
          >
            <option value="">{t('shipping.choose')}</option>
            {destinations.map(row => (
              <option key={row.countryCode} value={row.countryCode}>
                {destinationLabel(row.countryCode, row.countryName, locale)}
              </option>
            ))}
          </select>
        </label>
      )}
      {country && !paused && (
        <label>
          {t('fields.postalCode')}
          <input
            className="block w-full rounded-md border p-2"
            value={postalCode}
            maxLength={32}
            onChange={e => setPostal(e.target.value)}
          />
        </label>
      )}
      <div role="status">
        {(country ? !paused : couponCode && error !== 'CHECKOUT_PAUSED') &&
          (!current ? (
            t('actions.processing')
          ) : current.reason ? (
            laneMessage(current.reason, t)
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
  return (
    <>
      <LaneDetails lane={totals.lane} />
      <PolicyDetails policy={totals.policy} />
      {rows.map(([label, amount]) => (
        <div
          key={label}
          className="flex justify-between gap-4 last:font-semibold"
        >
          <span>{label}</span>
          <span>{formatCurrency(amount || 0, totals.currency)}</span>
        </div>
      ))}
    </>
  );
}

type Lane = {
  name: string;
  code: string;
  currency: string;
  base: number;
  byWeight: number;
  fuel: number;
  waived: boolean;
  deliveryMinDays: number | null;
  deliveryMaxDays: number | null;
};
export function laneMessage(reason: string, t: (key: string) => string) {
  switch (reason) {
    case 'POSTAL_REQUIRED':
      return t('lane.postal');
    case 'WEIGHT_REQUIRED':
      return t('lane.missing');
    case 'RESTRICTED':
      return t('lane.restricted');
    case 'OVERWEIGHT':
      return t('lane.heavy');
    default:
      return t('lane.none');
  }
}
export function LaneDetails({ lane }: { lane?: Lane | null }) {
  const { t } = useStaticTranslations('checkout');
  if (!lane) return null;
  const money = (amount: number) => formatCurrency(amount, lane.currency);
  return (
    <div
      className="text-muted-foreground text-sm break-words"
      data-testid="lane-cost"
    >
      {lane.code} · {lane.name}{' '}
      {lane.deliveryMinDays && lane.deliveryMaxDays
        ? `${lane.deliveryMinDays}–${lane.deliveryMaxDays} ${t('lane.days')}`
        : ''}
      <p>
        {t('lane.base')} {money(lane.base)} + {t('lane.weight')}{' '}
        {money(lane.byWeight)} + {t('lane.fuel')} {money(lane.fuel)}{' '}
        {lane.waived && t('lane.waived')}
      </p>
    </div>
  );
}

export function PolicyDetails({
  policy: p,
}: {
  policy?: Totals['policy'] | null;
}) {
  const { t } = useStaticTranslations('checkout');
  if (!p?.revision) return null;
  return (
    <p data-testid="cost-policy" className="text-muted-foreground text-sm">
      {t('basis')} · {p.country} {p.currency} v{p.revision} · {t('summary.tax')}{' '}
      {p.taxRate} · {t('summary.duty')} {p.dutyRate} (&gt; {p.threshold}{' '}
      {p.thresholdCurrency}) · {t('summary.insurance')} {p.insuranceRate}
    </p>
  );
}
