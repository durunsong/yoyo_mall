'use client';

import { ShoppingPreferenceButton } from '@/components/layout/shopping-preference-button';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { CartLines } from './cart-lines';
import { catalogPath } from '@/lib/i18n/locale';
import Link from 'next/link';
import { ArrowRight, ShoppingBag } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { CartStatus, useCartStatus } from '@/components/cart/cart-sync';
import { useCartStore } from '@/store/cart-store';
import { formatCurrency, cartCurrency } from '@/lib/currency';

export function CartDrawer() {
  const { openModal } = useAuthModal();
  const owner = useCartStore(state => state.owner);
  const items = useCartStore((state) => state.items);
  const isOpen = useCartStore((state) => state.isOpen);
  const closeCart = useCartStore((state) => state.closeCart);
  const syncStatus = useCartStatus();
  const { t, preferences, locale } = useStaticTranslations('cart');
  const format = preferences?.markets.find(m => m.country === preferences.country)?.format;
  const currency = cartCurrency(items);
  const money = (amount: number) => currency ? formatCurrency(amount, currency, {}, format) : '—';
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0);

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && closeCart()}>
      <SheetContent
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        onEscapeKeyDown={event => {
          // Let the first Escape cancel the quantity edit without dismissing the drawer.
          if (event.target instanceof HTMLInputElement && event.target.hasAttribute('data-quantity-draft')) {
            event.preventDefault();
          }
        }}
      >
        <SheetHeader className="border-b py-4 pr-10 pl-4 text-left">
          <SheetTitle className="flex items-center flex-wrap gap-2 text-lg">
            <ShoppingBag className="h-5 w-5 text-primary" />
            {t('title')}
            {itemCount > 0 && (
              <span className="text-sm font-normal text-muted-foreground">{t('itemsCount', { count: itemCount })}</span>
            )}
          </SheetTitle>
          <ShoppingPreferenceButton />
          <SheetDescription className="sr-only">{t('drawerDescription')}</SheetDescription>
        </SheetHeader>

        {(syncStatus === 'loading' && !items.length) || syncStatus === 'error' || syncStatus === 'review' ? <CartStatus /> : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              <ShoppingBag className="h-7 w-7 text-muted-foreground" />
            </div>
            <h2 className="text-lg font-semibold">{t('empty')}</h2>
            <p className="mt-2 max-w-xs text-sm text-muted-foreground">{t('emptyCartDesc')}</p>
            <Button className="mt-6" onClick={closeCart} asChild>
              <Link href={catalogPath(locale, 'products')}>{t('continueShopping')}</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4">
              {(syncStatus === 'syncing' || syncStatus === 'loading') && (
                <span role="status" className="sr-only">{t('loading')}</span>
              )}
              <CartLines items={items} format={format} onNavigate={closeCart} />
              <Button asChild variant="link" className="px-0 text-[#073f35]">
                <Link href="/cart" onClick={closeCart}>{t('shoppingCart')} <ArrowRight className="ml-2 size-4" /></Link>
              </Button>
              <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{t('feesNote')}</p>
            </div>

            <div className="border-t bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
              <div className="flex items-center gap-3">
                <div className="max-w-[42%] [overflow-wrap:anywhere]">
                  <span className="block text-xs text-muted-foreground">{t('subtotal')}</span>
                  <strong className="text-lg tabular-nums">{money(subtotal)}</strong>
                </div>
                <Button
                  className="h-auto min-h-12 min-w-0 flex-1 gap-2 rounded-xl bg-[#073f35] px-3 font-semibold whitespace-normal hover:bg-[#073f35]/90"
                  asChild={!!owner && syncStatus === 'ready'}
                  disabled={syncStatus !== 'ready'}
                  onClick={() => { closeCart(); if (!owner) openModal('login'); }}
                >
                  {owner && syncStatus === 'ready' ? (
                    <Link href={currency ? '/checkout' : '/cart'}>
                      {t(currency ? 'proceedToCheckout' : 'currencyMismatch')}
                      <ArrowRight className="size-4 shrink-0" />
                    </Link>
                  ) : t('proceedToCheckout')}
                </Button>
              </div>
              <Button variant="ghost" className="mt-1 w-full" onClick={closeCart}>
                {t('continueShopping')}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
