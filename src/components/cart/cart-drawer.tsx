'use client';

import { useDialogReturnFocus } from '@/hooks/use-dialog-return-focus';

import { ShoppingPreferenceButton } from '@/components/layout/shopping-preference-button';
import { useAuthModal } from '@/hooks/use-auth-modal';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { CartStatus, useCartLine, useCartStatus } from '@/components/cart/cart-sync';
import { useCartStore } from '@/store/cart-store';
import { formatCurrency, cartCurrency } from '@/lib/currency';

const PLACEHOLDER_IMAGE =
  'https://next-static-oss.oss-cn-shanghai.aliyuncs.com/placeholder.png';

export function CartDrawer() {
  const returnFocus = useDialogReturnFocus();
  const { openModal } = useAuthModal();
  const owner = useCartStore(state => state.owner);
  const items = useCartStore((state) => state.items);
  const isOpen = useCartStore((state) => state.isOpen);
  const closeCart = useCartStore((state) => state.closeCart);
  const changeLine = useCartLine();
  const syncStatus = useCartStatus();
  const { t } = useStaticTranslations('cart');
  const currency = cartCurrency(items);
  const money = (amount: number) => currency ? formatCurrency(amount, currency) : '—';
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0);

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && closeCart()}>
      <SheetContent {...returnFocus} className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-6 py-5 text-left">
          <SheetTitle className="flex items-center gap-2 text-xl">
            <ShoppingBag className="h-5 w-5 text-primary" />
            {t('title')}
            {itemCount > 0 && (
              <span className="text-sm font-normal text-muted-foreground">{t('itemsCount', { count: itemCount })}</span>
            )}
          </SheetTitle>
          <ShoppingPreferenceButton />
          <SheetDescription className="sr-only">{t('drawerDescription')}</SheetDescription>
        </SheetHeader>

        {syncStatus !== 'ready' ? <CartStatus /> : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              <ShoppingBag className="h-7 w-7 text-muted-foreground" />
            </div>
            <h2 className="text-lg font-semibold">{t('empty')}</h2>
            <p className="mt-2 max-w-xs text-sm text-muted-foreground">{t('emptyCartDesc')}</p>
            <Button className="mt-6" onClick={closeCart} asChild>
              <Link href="/products">{t('continueShopping')}</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-1 overflow-y-auto px-6 py-4">
              {items.map((item) => {
                return (
                  <div key={item.id} className="flex gap-3 border-b py-4 last:border-0">
                    <Link href={`/products/${item.productId}`} onClick={closeCart} className="shrink-0">
                      <Image
                        src={item.image || PLACEHOLDER_IMAGE}
                        alt={item.name}
                        width={72}
                        height={72}
                        className="h-[72px] w-[72px] rounded-md object-cover"
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/products/${item.productId}`}
                          onClick={closeCart}
                          className="line-clamp-2 text-sm font-medium leading-5 hover:text-primary"
                        >
                          {item.name}
                        </Link>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="-mr-2 -mt-2 h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                          aria-label={t('removeNamed', { name: item.name })}
                          onClick={() => changeLine(item.id, 0)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-center rounded-md border">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-r-none"
                            aria-label={t('decrease')}
                            disabled={item.quantity <= 1}
                            onClick={() => changeLine(item.id, item.quantity - 1)}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </Button>
                          <span className="w-8 text-center text-sm tabular-nums">{item.quantity}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-l-none"
                            aria-label={t('increase')}
                            onClick={() => changeLine(item.id, item.quantity + 1)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <span className="text-sm font-semibold tabular-nums">
                          {item.currency ? formatCurrency(item.price * item.quantity, item.currency) : t('guest.unavailable')}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t bg-muted/30 px-6 py-5">
              <div className="mb-4 flex items-center justify-between text-base font-semibold">
                <span>{t('subtotal')}</span>
                <span className="tabular-nums">{money(subtotal)}</span>
              </div>
              <p className="mb-4 text-xs text-muted-foreground">{t('feesNote')}</p>
              {!owner ? <Button className="h-11 w-full" onClick={() => { closeCart(); openModal('login'); }}>
                {t('proceedToCheckout')}
              </Button> : <Button className="h-11 w-full justify-between" asChild onClick={closeCart}>
                <Link href={currency ? '/checkout' : '/cart'}>
                  {t(currency ? 'proceedToCheckout' : 'currencyMismatch')}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>}
              <Button variant="ghost" className="mt-2 w-full" onClick={closeCart}>
                {t('continueShopping')}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
