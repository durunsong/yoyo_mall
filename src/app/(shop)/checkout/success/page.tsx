'use client';

import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { Button } from '@/components/ui/button';
import { refreshAfterPurchase } from '@/lib/cart/sync';

type Result = {
  state:
    | 'PAID'
    | 'PROCESSING'
    | 'LOGIN'
    | 'RETRY'
    | 'MISSING'
    | 'ERROR'
    | 'CANCELLED'
    | 'REFUNDED';
  orderNumber?: string;
  cleanup?: string;
};
function ReturnPage() {
  const id = useSearchParams()?.get('orderId') ?? '';
  const { data, status } = useSession();
  return (
    <ResultPanel key={`${data?.user?.id}:${id}`} id={id} status={status} />
  );
}
function ResultPanel({ id, status }: { id: string; status: string }) {
  const { t } = useStaticTranslations('checkout');
  const { openModal } = useAuthModal();
  const [result, setResult] = useState<Result>({ state: 'PROCESSING' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const url = new URL(location.href);
    url.search = '';
    if (id) url.searchParams.set('orderId', id);
    history.replaceState(history.state, '', url.pathname + url.search);
    if (!id || status !== 'authenticated') return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function check(left: number) {
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch('/api/payments/stripe/result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: id }),
          signal: controller.signal,
        });
        const value: Result = await response.json();
        if (!active) return;
        if (!response.ok && response.status !== 401 && response.status !== 404)
          throw Error();
        setResult(value);
        if (value.state === 'PAID' && value.cleanup !== 'RETRY')
          void refreshAfterPurchase();
        if (value.state === 'PROCESSING' && left > 0)
          timer = setTimeout(() => check(left - 1), 2000);
      } catch {
        if (active) setResult({ state: 'ERROR' });
      } finally {
        clearTimeout(timeout);
      }
    }
    void check(5);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [attempt, id, status]);
  const text = {
    PAID: t('review.successTitle'),
    LOGIN: t('toast.loginRequired'),
    MISSING: t('result.missing'),
    RETRY: t('result.declined'),
    PROCESSING: t('result.processing'),
    ERROR: t('result.timeout'),
    CANCELLED: t('result.cancelled'),
    REFUNDED: t('result.refunded'),
  };
  const { cleanup } = result;
  const state = !id ? 'MISSING' : status === 'unauthenticated' ? 'LOGIN' : result.state;
  return (
    <section
      className="mx-auto max-w-xl space-y-5 px-6 py-16"
      aria-live="polite"
    >
      <h1 className="text-2xl font-semibold">{text[state]}</h1>
      {state === 'PAID' && (
        <p>
          {t('review.orderNumberLabel')}: {result.orderNumber}
        </p>
      )}
      {cleanup === 'RETRY' && <p>{t('result.cleanup')}</p>}
      {cleanup === 'REVIEW' && <p>{t('result.review')}</p>}
      <div className="flex flex-wrap gap-3">
        {state === 'LOGIN' && (
          <Button onClick={() => openModal('login')}>
            {t('result.login')}
          </Button>
        )}
        {state === 'RETRY' && (
          <Button asChild>
            <Link href={`/checkout?orderId=${encodeURIComponent(id)}`}>
              {t('shipping.resume')}
            </Link>
          </Button>
        )}
        {(state === 'PROCESSING' ||
          state === 'ERROR' ||
          cleanup === 'RETRY') && (
          <Button onClick={() => setAttempt(n => n + 1)}>
            {t('result.retry')}
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link
            href={
              id && !['LOGIN', 'MISSING'].includes(state)
                ? `/account/orders/${encodeURIComponent(id)}`
                : '/account/orders'
            }
          >
            {t('review.viewOrders')}
          </Link>
        </Button>
      </div>
    </section>
  );
}
export default function Success() {
  return (
    <Suspense fallback={
      <LoadingRegion className="mx-auto max-w-xl space-y-5 px-6 py-16">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-10 w-32" />
      </LoadingRegion>
    }>
      <ReturnPage />
    </Suspense>
  );
}
