'use client';

import { CartItemsSkeleton, CartSkeleton } from '@/components/cart/cart-skeleton';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { cartStatusFor, useCartStore } from '@/store/cart-store';
import { useI18n, useStaticTranslations } from '@/hooks/use-i18n';
import { toast } from 'sonner';
import { changeCartLine, connectCart, refreshCart, respondToDraft } from '@/lib/cart/sync';
import { formatCurrency } from '@/lib/currency';
import { Button } from '@/components/ui/button';

export function CartSync() {
  const { data, status } = useSession();
  const owner = status === 'authenticated' ? data?.user?.id ?? null : null;
  useEffect(() => connectCart(owner, status === 'loading'), [owner, status]);
  const review = useCartStore(cart => cart.owner === owner && cart.syncStatus === 'review' ? cart.review : undefined);
  const { t, locale } = useStaticTranslations('cart');
  const { preferences } = useI18n();
  const selection = `${locale}:${preferences?.previous ?? ''}`;
  const lastSelection = useRef(selection);
  useEffect(() => {
    if (lastSelection.current === selection) return;
    lastSelection.current = selection;
    if (status !== 'loading') void refreshCart();
  }, [selection, status]);
  if (!review) return null;
  return <section aria-label={t('guest.review')} className="fixed inset-x-3 bottom-4 z-50 mx-auto max-h-[75vh] max-w-lg space-y-3 overflow-auto rounded-xl border bg-background p-5 shadow-xl">
    <h2 className="font-semibold">{t('guest.review')}</h2>
    <p className="text-sm">{t('guest.check')}</p>
    {review.items.map((row, i) => <div key={row.id} className="space-y-1 border-t pt-2">
      <p>{row.name} · {row.currency ? formatCurrency(row.price, row.currency) : t('guest.unavailable')} × {row.quantity}</p>
      <p className="text-sm">{t('guest.current', { count: row.current ?? 0 })}</p>
      {row.quantity > row.available && <p role="alert" className="text-destructive">{t('guest.limit', { count: row.available })}</p>}
      {row.quantity > 1 && <Button size="sm" variant="outline" onClick={() => void respondToDraft('adjust', i, row.quantity - 1)}>{t('decrease')}</Button>}
      <Button size="sm" variant="ghost" onClick={() => void respondToDraft('adjust', i, 0)}>{t('removeNamed', { name: row.name })}</Button>
    </div>)}
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => void respondToDraft('confirm')} disabled={review.items.some(item => item.quantity > item.available)}>{t('guest.merge')}</Button>
      <Button variant="outline" onClick={() => void refreshCart()}>{t('retry')}</Button>
      <Button variant="ghost" onClick={() => void respondToDraft('discard')}>{t('guest.discard')}</Button>
    </div>
  </section>;
}

export function useCartStatus() {
  const { data, status } = useSession();
  const current = useCartStore(cart => cartStatusFor(data?.user?.id ?? null, cart));
  return status === 'loading' ? 'loading' : current;
}

export function CartStatus({ view = 'compact' }: { view?: 'cart' | 'checkout' | 'compact' | 'preview' }) {
  const status = useCartStatus();
  const { t } = useStaticTranslations('cart');
  if (status === 'ready') return null;
  if (status === 'review') return <p role="status">{t('guest.review')}</p>;
  if (status === 'error') return (
    <div role="alert" className="space-y-3 p-6 text-center">
      <p>{t('syncFailed')}</p>
      <Button type="button" onClick={() => void refreshCart()}>{t('retry')}</Button>
    </div>
  );
  if (view === 'compact' || view === 'preview') return <CartItemsSkeleton preview={view === 'preview'} />;
  return <CartSkeleton checkout={view === 'checkout'} />;
}

export function useCartLine() {
  const { t } = useStaticTranslations('cart');
  return async (id: string, quantity: number) => {
    try {
      await changeCartLine(id, quantity);
      if (!quantity) toast.success(t('itemRemoved'));
    } catch {
      toast.error(t(quantity ? 'updateFailed' : 'removeFailed'));
    }
  };
}
