/**
 * 购物车页面
 * 展示购物车商品列表、数量管理、价格计算、优惠券应用
 */

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { CartLines } from '@/components/cart/cart-lines';
import { catalogPath } from '@/lib/i18n/locale';
import { useRouter } from 'next/navigation';
import { ShoppingPreferenceButton } from '@/components/layout/shopping-preference-button';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { useSession } from 'next-auth/react';
import {
  ShoppingCart,
  Lock,
  ArrowRight,
  Tag,
  X,
  ShoppingBag,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useI18n, useStaticTranslations } from '@/hooks/use-i18n';
import { CartStatus, useCartStatus } from '@/components/cart/cart-sync';
import { useCartStore } from '@/store/cart-store';
import { toast } from 'sonner';
import { formatCurrency, cartCurrency } from '@/lib/currency';
import { DeliveryEstimate } from '@/components/cart/delivery-estimate';

export default function CartPage() {
  const router = useRouter();
  const { openModal } = useAuthModal();
  const { data: session } = useSession();
  const { t, locale } = useStaticTranslations('cart');
  const { t: tCheckout } = useStaticTranslations('checkout');
  const { t: tProduct } = useStaticTranslations('product');
  
  const {
    items,
    coupon,
    applyCoupon,
    clearCoupon,
  } = useCartStore();
  const { preferences } = useI18n();
  const format = preferences?.markets.find(m => m.country === preferences.country)?.format;
  const [estimateCountry, setEstimateCountry] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  
  useEffect(() => {
    if (coupon?.code) {
      setCouponInput(coupon.code);
    } else {
      setCouponInput('');
    }
  }, [coupon]);

  const currency = cartCurrency(items);
  const money = (amount: number) => currency ? formatCurrency(amount, currency, {}, format) : '—';

  // 计算总价
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  // 应用优惠券
  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) {
      toast.error(t('enterCouponCode'));
      return;
    }

    if (!session?.user) {
      toast.error(tProduct('toast.loginRequired'));
      return;
    }

    const owner = useCartStore.getState().owner;
    const initialItems = useCartStore.getState().items;
    setApplyingCoupon(true);
    try {
      const response = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput }),
      });

      const data = await response.json();

      if (owner !== useCartStore.getState().owner || initialItems !== useCartStore.getState().items) return;
      if (!response.ok || !data.success) {
        if (data.error === 'CHECKOUT_PAUSED') return toast.error(tCheckout('shipping.paused'));
        if (data.error === 'COUPON_MIN_AMOUNT') return toast.error(tCheckout('quote.minimum'));
        if (data.error === 'COUPON_LIMIT_REACHED') return toast.error(tCheckout('quote.exhausted'));
        return toast.error(t('invalidCoupon'));
      }

      applyCoupon({
        code: data.data.coupon.code,
      });
      setCouponInput(data.data.coupon.code);
      toast.success(t('couponApplied'));
    } catch (error) {
      console.error('验证优惠券失败:', error);
      if (owner === useCartStore.getState().owner) toast.error(t('couponError'));
    } finally {
      setApplyingCoupon(false);
    }
  };

  // 移除优惠券
  const handleRemoveCoupon = () => {
    setCouponInput('');
    clearCoupon();
    toast.success(t('couponRemoved'));
  };

  const syncStatus = useCartStatus();

  // 结算
  const handleCheckout = () => {
    if (useCartStore.getState().syncStatus !== 'ready') return;
    if (items.length === 0) {
      toast.error(t('empty'));
      return;
    }
    if (!session?.user) return openModal('login');
    router.push('/checkout');
  };

  if ((syncStatus === 'loading' || syncStatus === 'error') && !items.length)
    return <CartStatus view="cart" />;

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-md text-center">
            <div className="mb-6 flex justify-center">
              <div className="rounded-full bg-gray-100 p-6">
                <ShoppingCart className="h-16 w-16 text-gray-400" />
              </div>
            </div>
            <h2 className="mb-2 text-2xl font-bold text-gray-900">
              {t('empty')}
            </h2>
            <p className="mb-6 text-gray-600">
              {t('emptyCartDesc')}
            </p>
            <Button size="lg" className="rounded-xl" asChild>
              <Link href={catalogPath(locale, 'products')} className="gap-2">
                <ShoppingBag className="h-5 w-5" />
                {t('continueShopping')}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-7xl px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
          <h1 className="flex flex-wrap items-baseline gap-2 text-xl font-bold lg:text-3xl">
            {t('shoppingCart')}
            <span className="text-sm font-normal text-muted-foreground">
              {t('itemsCount', { count: items.reduce((count, item) => count + item.quantity, 0) })}
            </span>
          </h1>
          <ShoppingPreferenceButton />
        </div>

        {/* Keep current lines on screen while a write is syncing. */}
        {syncStatus === 'error' || syncStatus === 'review' ? <CartStatus view="cart" /> : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-10 lg:pt-5">
            <div className="min-w-0 lg:col-span-2">
              {(syncStatus === 'syncing' || syncStatus === 'loading') && (
                <span role="status" className="sr-only">{t('loading')}</span>
              )}
              <CartLines items={items} format={format} />
              <Link href={catalogPath(locale, 'products')} className="flex items-center gap-2 border-t pt-4 text-sm font-medium text-primary hover:underline">
                <ArrowRight className="size-4 rotate-180" />
                {t('continueShopping')}
              </Link>
            </div>

            <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24 lg:self-start">
              <section className="space-y-3 rounded-2xl bg-primary/5 p-4">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <Tag className="size-4" />
                  {t('coupon')}
                </h2>
                {coupon ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Badge variant="default" className="break-all">
                        {coupon.code}
                      </Badge>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      aria-label={t('removeCoupon')}
                      onClick={handleRemoveCoupon}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex max-w-md gap-2">
                    <Input
                      aria-label={t('couponCode')}
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder={t('enterCouponCode')}
                      className="min-w-0 flex-1 bg-white"
                    />
                    <Button
                      onClick={handleApplyCoupon}
                      disabled={!currency || applyingCoupon || !couponInput.trim()}
                    >
                      {t('apply')}
                    </Button>
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h2 className="text-lg font-semibold">{t('orderSummary')}</h2>
                <div className="flex justify-between gap-2 text-sm">
                  <span>{t('subtotal')}</span>
                  <span className="font-semibold tabular-nums">{money(subtotal)}</span>
                </div>
                {currency && <DeliveryEstimate key={preferences?.previous} items={items} currency={currency}
                  couponCode={coupon?.code} initialCountry={preferences?.confirmed ? preferences.country : estimateCountry}
                  onCountryChange={setEstimateCountry} />}
                <p className="text-xs text-muted-foreground">{t('feesNote')}</p>
              </section>
              <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 lg:static lg:border-0 lg:p-0">
                {currency && (
                  <div className="max-w-[42%] [overflow-wrap:anywhere] lg:hidden">
                    <span className="block text-xs text-muted-foreground">{t('subtotal')}</span>
                    <strong className="text-lg tabular-nums">{money(subtotal)}</strong>
                  </div>
                )}
                <Button
                  className="h-auto min-h-12 min-w-0 flex-1 gap-2 rounded-xl px-3 font-semibold whitespace-normal"
                  onClick={handleCheckout}
                  disabled={!currency || items.length === 0 || syncStatus !== 'ready'}
                >
                  {currency ? t('proceedToCheckout') : t('currencyMismatch')}
                  <ArrowRight className="size-4 shrink-0" />
                </Button>
              </div>
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Lock className="size-4 text-primary" /> {t('secureCheckout')}
              </p>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
