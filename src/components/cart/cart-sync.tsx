'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { cartStatusFor, useCartStore } from '@/store/cart-store';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { toast } from 'sonner';
import { changeCartLine, connectCart, refreshCart } from '@/lib/cart/sync';
import { Button } from '@/components/ui/button';

export function CartSync() {
  const { data, status } = useSession();
  const owner = status === 'authenticated' ? data?.user?.id ?? null : null;
  useEffect(() => connectCart(owner, status === 'loading'), [owner, status]);
  return null;
}

export function useCartStatus() {
  const { data, status } = useSession();
  const current = useCartStore(cart => cartStatusFor(data?.user?.id ?? null, cart));
  return status === 'loading' ? 'loading' : current;
}

export function CartStatus() {
  const status = useCartStatus();
  const { t } = useStaticTranslations('cart');
  if (status === 'ready') return null;
  if (status === 'error') return (
    <div role="alert" className="space-y-3 p-6 text-center">
      <p>{t('syncFailed')}</p>
      <Button type="button" onClick={() => void refreshCart()}>{t('retry')}</Button>
    </div>
  );
  return <p className="p-6 text-center" role="status" aria-busy="true">{t('loading')}</p>;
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
