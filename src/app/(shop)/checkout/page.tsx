/**
 * 结算页面
 * 完整的订单结算流程：地址选择 → 支付方式 → 订单确认 → 支付
 */

'use client';

import { regionalError } from '@/lib/regional';
import { LoadingRegion } from '@/components/ui/skeleton';

import { CartSkeleton, ShippingFieldsSkeleton } from '@/components/cart/cart-skeleton';

import { reportShopping, shoppingAllowed } from '@/lib/performance';
import { useState, useEffect, useRef } from 'react';
import { shippingSchema, type ShippingAddress, type Destination } from '@/lib/shipping-address';
import { destinationLabel } from '@/lib/destination-label';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { useSession } from 'next-auth/react';
import {
  CreditCard,
  MapPin,
  ShoppingBag,
  ChevronRight,
  Lock,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useI18n, useStaticTranslations } from '@/hooks/use-i18n';
import type { CartItem } from '@/types';

import { QuoteBreakdown,laneMessage,type Totals } from '@/components/cart/delivery-estimate';
import { CartStatus } from '@/components/cart/cart-sync';
import { verifyCheckoutCart, withCartLock } from '@/lib/cart/sync';
import { useCartStore } from '@/store/cart-store';
import { formatCurrency, cartCurrency } from '@/lib/currency';
import { toast } from 'sonner';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { calculateCheckoutTotals } from '@/lib/pricing';

type PendingOrderItem = Pick<CartItem, 'id' | 'productId' | 'quantity'> & {
  unitPrice: string | number;
  variantId?: string | null;
  displayName?: string | null;
  productSnapshot?: { image?: string; variant?: { name?: string; sku?: string } } | null;
  product?: { images?: { url: string }[] } | null;
  variant?: { attributes?: CartItem['attributes'] } | null;
};

type Quote = Totals & {
  currency: string; delivery: string; id: string; expiresAt: string;
  prices: { unitPrice: number }[];
};

// Stripe Promise
const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_STRIPE_PUBLIC_KEY ||
    '',
);

// 结算步骤枚举
enum CheckoutStep {
  SHIPPING = 'shipping',
  PAYMENT = 'payment',
  REVIEW = 'review',
}

type SavedAddress = ShippingAddress & { id: string; isDefault: boolean; type: string };
const blankAddress: ShippingAddress = {
  firstName: '', lastName: '', email: '', phone: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', country: '',
};

function toForm(address: Partial<ShippingAddress> | null, email: string): ShippingAddress {
  return {
    firstName: address?.firstName ?? '', lastName: address?.lastName ?? '',
    email: address?.email ?? email, phone: address?.phone ?? '',
    addressLine1: address?.addressLine1 ?? '', addressLine2: address?.addressLine2 ?? '',
    city: address?.city ?? '', state: address?.state ?? '', postalCode: address?.postalCode ?? '',
    country: address?.country?.trim().toUpperCase() ?? '',
  };
}

export default function CheckoutPage() {
  const resumeOrderId = useSearchParams()?.get('orderId') ?? null;
  const { data } = useSession();
  return <Checkout key={`${data?.user?.id}:${resumeOrderId ?? ''}`} resumeOrderId={resumeOrderId} />;
}

function Checkout({ resumeOrderId }: { resumeOrderId: string | null }) {
  const router = useRouter();
  const { preferences } = useI18n();
  const format = preferences?.markets.find(m => m.country === preferences.country)?.format;
  const { openModal } = useAuthModal();
  const { t, locale } = useStaticTranslations('checkout');
  const { t: common } = useStaticTranslations('common');
  const { data: session, status } = useSession();
  const {
    items: cartItems,
    syncStatus,
    owner,
    coupon: appliedCoupon,
  } = useCartStore();

  const [orderItems, setOrderItems] = useState<CartItem[] | null>(null);
  const items = orderItems ?? cartItems;
  const cartReady = syncStatus === 'ready' && owner === session?.user?.id;
  const [currentStep, setCurrentStep] = useState<CheckoutStep>(CheckoutStep.SHIPPING);
  const [clientSecret, setClientSecret] = useState('');
  const [shippingAddressId, setShippingAddressId] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'error' | 'paused'>('loading');
  const [reload, setReload] = useState(0);
  const [setDefault, setDefaultIntent] = useState(false);
  const [invalidField, setInvalidField] = useState('');
  const [source, setSource] = useState('snapshot');
  const [creatingCheckout, setCreatingCheckout] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [resumeLoading, setResumeLoading] = useState(Boolean(resumeOrderId));
  const [serverTotals, setServerTotals] = useState<{
    currency: string;
    subtotal: number;
    shipping: number;
    tax: number;
    duty: number;
    insurance: number;
    discount: number;
    total: number;
  } | null>(null);
  const [shippingAddress, setShippingAddress] = useState(blankAddress);
  const destination = destinations.find(d => d.countryCode === shippingAddress.country);
  const email = session?.user?.email ?? '';
  const fields = {
    firstName: t('fields.firstName'), lastName: t('fields.lastName'),
    email: t('fields.email'), phone: t('fields.phone'),
    addressLine1: t('fields.address'), addressLine2: t('fields.addressLine2'),
    city: t('fields.city'), state: t('fields.state'), postalCode: t('fields.postalCode'),
  };
  const fieldId = (key: string) => key === 'addressLine1' ? 'address' : key;
  const reportInvalid = (key: string) => {
    setInvalidField(key);
    requestAnimationFrame(() => document.getElementById(fieldId(key))?.focus());
  };
  const edit = (key: keyof ShippingAddress, value: string) => {
    setShippingAddressId(null);
    setInvalidField('');
    setShippingAddress({ ...shippingAddress, [key]: value });
  };

  useEffect(() => {
    if (status !== 'authenticated' || resumeOrderId) return;
    const controller = new AbortController();
    fetch('/api/user/addresses', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Address book unavailable');
        const result = await response.json();
        if (controller.signal.aborted) return;
        const list = result.data.filter((item: SavedAddress) => item.type === 'SHIPPING');
        setSaved(list);
        setDestinations(result.destinations);
        const selected = list.find((item: SavedAddress) => item.isDefault);
        setShippingAddressId(selected?.id ?? null);
        setShippingAddress(toForm(selected, email));
        setLoadStatus(result.checkoutPaused || !result.destinations.length ? 'paused' : 'ready');
      }).catch(() => { if (!controller.signal.aborted) setLoadStatus('error'); });
    return () => controller.abort();
  }, [email, status, resumeOrderId, reload]);
  const currency = serverTotals?.currency ?? cartCurrency(items);
  const analyticsAttempt = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!cartReady || !items.length || !currency || pendingOrderId || resumeOrderId || !shoppingAllowed()) return;
    if (!analyticsAttempt.current && crypto.randomUUID) {
      analyticsAttempt.current = crypto.randomUUID();
      reportShopping('checkout', currency, undefined, undefined, analyticsAttempt.current);
    }
  }, [cartReady, items.length, currency, pendingOrderId, resumeOrderId]);
  const money = (amount: number) => currency ? formatCurrency(amount, currency, {}, format) : '—';

  useEffect(() => {
    if (!resumeOrderId || status !== 'authenticated') return;
    let active = true;

    const resumePendingOrder = async () => {
      try {
        const response = await fetch(`/api/orders/${encodeURIComponent(resumeOrderId)}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
        const payload = await response.json();
        const pendingOrder = payload?.data;
        if (!response.ok || !payload?.success || !pendingOrder || pendingOrder.status !== 'PENDING') {
          throw new Error(t('toast.orderNotResumable'));
        }

        if (!active) return;
        if (pendingOrder.payments?.some((row: { status: string }) => row.status === 'PROCESSING')) {
          router.replace(`/checkout/success?orderId=${pendingOrder.id}`);
          return;
        }
        setPendingOrderId(pendingOrder.id);
        setSource(pendingOrder.shippingAddressSource);
        setShippingAddress(toForm(pendingOrder.shippingAddress, ''));
        setOrderItems(pendingOrder.items.map((item: PendingOrderItem) => ({
            id: item.id,
            productId: item.productId,
            quantity: Number(item.quantity),
            price: Number(item.unitPrice),
            currency: pendingOrder.currency,
            name: [item.displayName || t('detail.unknownProduct'), item.productSnapshot?.variant?.name, item.productSnapshot?.variant?.sku].filter(Boolean).join(' · '),
            image: item.productSnapshot?.image ?? item.product?.images?.[0]?.url ?? '',
            variantId: item.variantId ?? undefined,
            attributes: item.variant?.attributes ?? undefined,
        })));
        setServerTotals({
          currency: pendingOrder.currency,
          subtotal: Number(pendingOrder.subtotal),
          shipping: Number(pendingOrder.shippingAmount),
          tax: Number(pendingOrder.taxAmount),
          duty: Number(pendingOrder.dutyAmount),
          insurance: Number(pendingOrder.insuranceAmount),
          discount: Number(pendingOrder.discountAmount),
          total: Number(pendingOrder.totalAmount),
        });

      } catch (error) {
        console.error('Failed to resume pending order:', error);
        if (active) {
          toast.error(error instanceof Error ? error.message : t('toast.orderNotResumable'));
          router.push('/account/orders');
        }
      } finally {
        if (active) setResumeLoading(false);
      }
    };

    resumePendingOrder();
    return () => {
      active = false;
    };
  }, [resumeOrderId, router, session?.user?.email, status, t]);

  // 计算总价
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const [couponCode, setCouponCode] = useState(appliedCoupon?.code ?? '');
  const [review, setReview] = useState<{ selection: string; quote: Quote; previous?: number }>();
  const selection = JSON.stringify({
    items: items.map(({ productId, variantId, quantity }) => ({ productId, variantId: variantId ?? undefined, quantity })),
    currency: currency ?? undefined,
    shippingAddressId: shippingAddressId ?? undefined, shippingAddress, setDefault,
    paymentMethod: 'CREDIT_CARD', couponCode: couponCode.trim() || undefined,
  });
  const quote = !pendingOrderId && review?.selection === selection ? review.quote : undefined;
  const displayedTotals = serverTotals ?? quote ?? calculateCheckoutTotals({ subtotal, shipping: 0, tax: 0 });
  const { discount, total } = displayedTotals;
  const quotePanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (quote) quotePanel.current?.scrollIntoView?.({ block: 'nearest' });
  }, [quote]);

  // 进入支付步骤
  const handleProceedToPayment = async () => {
    if (creatingCheckout || (!pendingOrderId && !cartReady)) return;
    if (!currency) return toast.error(t('currencyMismatch'));
    if (!pendingOrderId) {
      if (!destination || (preferences?.confirmed && destination.countryCode !== preferences.country)) return reportInvalid('country');
      const parsed = shippingSchema.safeParse(shippingAddress);
      if (!parsed.success) return reportInvalid(String(parsed.error.issues[0].path[0]));
      const regionalField = regionalError(destination.region, parsed.data);
      if (regionalField) return reportInvalid(regionalField);
      if (destination.requiresPostalCode && !parsed.data.postalCode) return reportInvalid('postalCode');
    }

    if (!session?.user) {
      toast.error(t('toast.loginRequired'));
      router.push('/cart');
      return;
    }

    setCreatingCheckout(true);
    try {
      let orderId = pendingOrderId;
      if (!orderId) {
        const orderResponse = await withCartLock(async () => {
          if (!await verifyCheckoutCart(session.user.id, items)) {
            setReview(undefined);
            throw new Error(t('toast.cartChanged'));
          }
          return fetch('/api/orders', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(shoppingAllowed() && analyticsAttempt.current ? { 'x-shopping-attempt': analyticsAttempt.current } : {}),
            },
            body: JSON.stringify({ ...JSON.parse(selection), quoteId: quote?.id }),
          });
        });

        const orderData = await orderResponse.json();
        if (!orderResponse.ok || !orderData.success || !orderData.data?.id) {
          if (orderData.quote) {
            setReview({ selection, quote: orderData.quote, previous: review?.quote.total });
            return;
          }
          if (orderData.error === 'CHECKOUT_PAUSED') {
            setReview(undefined);
            setLoadStatus('paused');
            return;
          }
          // Unknown outcome: keep the confirmed key until we recover the original order.
          if (orderResponse.status >= 500 || orderData.error === 'TRANSACTION_CONFLICT') {
            throw new Error(t('toast.orderFailed'));
          }
          setReview(undefined);
          if (orderData.error === 'COUPON_MIN_AMOUNT') return toast.error(t('quote.minimum'));
          if (orderData.error === 'COUPON_LIMIT_REACHED') return toast.error(t('quote.exhausted'));
          if (orderData.error?.includes('COUPON')) return toast.error(t('quote.invalid'));
          if (orderData.error === 'CART_CHANGED') return toast.error(t('toast.cartChanged'));
          if (orderData.error === 'INVALID_CURRENCY') return toast.error(t('currencyMismatch'));
          if (orderData.error === 'INVALID_SHIPPING') {if(orderData.reason)toast.error(laneMessage(orderData.reason,t));return reportInvalid(orderData.field || 'country');}
          throw new Error(t('toast.orderFailed'));
        }

        orderId = orderData.data.id;
        setPendingOrderId(orderId);
        setShippingAddress(shippingSchema.parse(shippingAddress));
        setOrderItems(items);
        setServerTotals({
          currency: orderData.data.currency,
          subtotal: Number(orderData.data.subtotal ?? subtotal),
          shipping: Number(orderData.data.shippingAmount),
          tax: Number(orderData.data.taxAmount),
          duty: Number(orderData.data.dutyAmount ?? 0),
          insurance: Number(orderData.data.insuranceAmount ?? 0),
          discount: Number(orderData.data.discountAmount ?? 0),
          total: Number(orderData.data.totalAmount ?? total),
        });
      }

      const response = await fetch('/api/payments/stripe/create-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, resume: Boolean(resumeOrderId) }),
        signal: AbortSignal.timeout(15000),
      });

      const data = await response.json();
      
      if (response.ok && data.success && data.data?.clientSecret) {
        if (['processing', 'succeeded', 'requires_capture'].includes(data.data.stripeStatus)) {
          router.replace(`/checkout/success?orderId=${orderId}`);
          return;
        }
        setClientSecret(data.data.clientSecret);
        setCurrentStep(CheckoutStep.PAYMENT);
      } else {
        throw new Error(t('toast.createPaymentFailed'));
      }
    } catch (error) {
      console.error('Payment intent error:', error);
      toast.error(
        error instanceof Error ? error.message : t('toast.paymentInitFailed'),
      );
    } finally {
      setCreatingCheckout(false);
    }
  };

  // 如果购物车为空，跳转回购物车
  useEffect(() => {
    if (cartReady && items.length === 0 && !pendingOrderId && !resumeLoading && !resumeOrderId) {
      router.push('/cart');
    }
  }, [cartReady, items, pendingOrderId, resumeLoading, resumeOrderId, router]);

  if (status === 'unauthenticated') return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-md space-y-5">
        <h1 className="text-center text-xl font-bold">{t('steps.review')}</h1>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <button onClick={() => router.push('/cart')} className="hover:underline">{common('cart')}</button>
          <span className="h-px flex-1 bg-border" />
          <strong aria-current="step" className="text-primary">{common('login')}</strong>
          <span className="h-px flex-1 bg-border" />
          <span>{t('steps.review')}</span>
        </div>
        <p className="rounded-2xl bg-primary/5 p-4 text-sm font-medium text-primary">{t('toast.loginRequired')}</p>
        <Button className="min-h-12 w-full rounded-xl" onClick={() => openModal('login')}>
          {t('result.login')} <ChevronRight className="ml-2 size-4" />
        </Button>
      </div>
    </div>
  );
  if (resumeOrderId && (resumeLoading || !pendingOrderId)) return <CartSkeleton checkout="resume" />;
  if (!resumeOrderId && !pendingOrderId && !cartReady) return <CartStatus view="checkout" />;
  if (!pendingOrderId && items.length && !currency) return (
    <div role="alert" className="mx-auto max-w-lg p-8">
      <p>{items.some(item => !item.currency) ? t('marketUnavailable') : t('currencyMismatch')}</p>
      <Button onClick={() => router.push('/cart')}>{t('shipping.reconfirm')}</Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-7xl px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8">
        <div className="mb-6 space-y-5">
          <h1 className="text-center text-xl font-bold lg:text-left lg:text-3xl">{t('pageTitle')}</h1>
          <ol className="flex items-center gap-2 text-center text-xs text-muted-foreground sm:text-sm">
            {[
              { step: CheckoutStep.SHIPPING, label: t('steps.shipping') },
              { step: CheckoutStep.PAYMENT, label: t('steps.payment') },
              { step: CheckoutStep.REVIEW, label: t('steps.review') },
            ].map(({ step, label }) => (
              <li key={step} aria-current={currentStep === step ? 'step' : undefined}
                className="flex items-center gap-2 not-last:flex-1 not-last:after:h-px not-last:after:flex-1 not-last:after:bg-border aria-[current=step]:font-semibold aria-[current=step]:text-primary">
                {label}
              </li>
            ))}
          </ol>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-10">
          <div className="min-w-0 lg:col-span-2">
            {/* 配送信息 */}
            {currentStep === CheckoutStep.SHIPPING && (
              <Card className="border-0 shadow-none">
                <CardHeader className="px-0 pt-0">
                  <CardTitle className="flex items-center gap-2 text-lg text-primary">
                    <MapPin className="h-5 w-5" />
                    {t('shipping.title')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 px-0">
                  {pendingOrderId ? (
                    <div className="space-y-2 break-words">
                      <p>{t('shipping.fixed')}</p>
                      {source !== 'snapshot' && <p>{source === 'addressBook' ? t('shipping.legacy') : t('shipping.missing')}</p>}
                      <p>{shippingAddress.firstName} {shippingAddress.lastName} · {shippingAddress.phone}</p>
                      <p>{shippingAddress.addressLine1} {shippingAddress.addressLine2}</p>
                      <p>{shippingAddress.city} {shippingAddress.state} {shippingAddress.postalCode} {shippingAddress.country}</p>
                      <p>{shippingAddress.email}</p>
                      <Button variant="outline" disabled={creatingCheckout} onClick={() => router.push('/cart')}>
                        {t('shipping.reconfirm')}
                      </Button>
                    </div>
                  ) : loadStatus === 'error' || loadStatus === 'paused' ? (
                    <div>
                      {loadStatus === 'paused' && <p role="alert">{t('shipping.paused')}</p>}
                      <Button variant="outline" onClick={() => { setLoadStatus('loading'); setReload(n => n + 1); }}>
                        {t('shipping.retry')}
                      </Button>
                    </div>
                  ) : loadStatus === 'loading' ? <LoadingRegion><ShippingFieldsSkeleton /></LoadingRegion> : (
                    <fieldset disabled={creatingCheckout} className="grid min-w-0 max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2 [&_input]:scroll-mb-28 [&_select]:scroll-mb-28">
                      <div className="min-w-0 sm:col-span-2">
                        <Label htmlFor="savedAddress">{t('shipping.saved')}</Label>
                        <select id="savedAddress" className="h-10 w-full rounded-md border px-2"
                          value={shippingAddressId ?? ''} aria-invalid={invalidField === 'savedAddress'}
                          onChange={event => {
                            const selected = saved.find(row => row.id === event.target.value);
                            setShippingAddressId(selected?.id ?? null);
                            setShippingAddress(toForm(selected ?? null, email));
                            setInvalidField('');
                            setDefaultIntent(false);
                          }}>
                          <option value="">{t('shipping.new')}</option>
                          {saved.map(row => <option key={row.id} value={row.id}>{row.firstName} {row.lastName} · {row.addressLine1} {row.addressLine2} · {row.country}</option>)}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <Label htmlFor="country">{t('fields.country')} *</Label>
                        <select id="country" required className="h-10 w-full rounded-md border px-2"
                          value={shippingAddress.country} aria-invalid={invalidField === 'country'}
                          onChange={event => edit('country', event.target.value)}>
                          <option value="">{t('shipping.choose')}</option>
                          {!destination && shippingAddress.country && <option disabled value={shippingAddress.country}>{shippingAddress.country} — {t('shipping.unsupported')}</option>}
                          {destinations.map(d => <option key={d.countryCode} value={d.countryCode}>{destinationLabel(d.countryCode, d.countryName, locale)} ({d.countryCode})</option>)}
                        </select>
                      </div>
                      {(Object.keys(fields) as (keyof typeof fields)[]).map(key => {
                        const required = key !== 'addressLine2' && (key !== 'postalCode' || destination?.requiresPostalCode === true);
                        return <div key={key} className="min-w-0">
                          <Label htmlFor={fieldId(key)}>{fields[key]}{required && ' *'}</Label>
                          <Input id={fieldId(key)} value={shippingAddress[key]} required={required}
                            type={key === 'phone' ? 'tel' : key === 'email' ? 'email' : 'text'}
                            aria-invalid={invalidField === key} onChange={event => edit(key, event.target.value)} />
                        </div>;
                      })}
                      <label className="flex items-center gap-2 sm:col-span-2">
                        <input type="checkbox" checked={setDefault} onChange={event => setDefaultIntent(event.target.checked)} />
                        {t('shipping.default')}
                      </label>
                      {invalidField && <p role="alert" className="text-destructive sm:col-span-2">
                        {invalidField === 'savedAddress' ? t('shipping.stale') : invalidField === 'country' ? t('shipping.unsupported') : t('shipping.invalid')}
                      </p>}
                      <Label htmlFor="checkoutCoupon">{t('quote.coupon')}</Label>
                      <Input id="checkoutCoupon" value={couponCode} onChange={event => setCouponCode(event.target.value)} />
                    </fieldset>
                  )}

                  {quote && <div ref={quotePanel} role="status" className="scroll-mt-24 scroll-mb-28 space-y-2 rounded-2xl bg-primary/5 p-4 text-sm [overflow-wrap:anywhere]">
                    {review?.previous !== undefined && <p className="font-medium">{t('quote.changed', { amount: money(review.previous) })}</p>}
                    <p>{quote.delivery} · {t('quote.expires', { time: format ? new Date(quote.expiresAt).toLocaleString(format) : new Date(quote.expiresAt).toLocaleTimeString() })}</p>
                    <QuoteBreakdown totals={quote} />
                  </div>}
                  <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 lg:static lg:border-0 lg:p-0">
                    <div className="max-w-[42%] [overflow-wrap:anywhere] lg:hidden">
                      <span className="block text-xs text-muted-foreground">{t(quote || serverTotals ? 'summary.total' : 'summary.subtotal')}</span>
                      <strong className="text-lg tabular-nums">{money(quote || serverTotals ? total : displayedTotals.subtotal)}</strong>
                    </div>
                    <Button
                      className="h-auto min-h-12 min-w-0 flex-1 rounded-xl px-3 font-semibold whitespace-normal"
                      size="lg"
                      onClick={handleProceedToPayment}
                      disabled={creatingCheckout || (!pendingOrderId && loadStatus !== 'ready') || source === 'missing'}
                    >
                      {creatingCheckout ? (
                        <>
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                          {t('actions.processing')}
                        </>
                      ) : (
                        <>
                          {pendingOrderId ? t('shipping.resume') : quote ? t('quote.confirm') : t('quote.review')}
                          <ChevronRight className="ml-2 h-5 w-5" />
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 支付方式 */}
            {currentStep === CheckoutStep.PAYMENT && clientSecret && pendingOrderId && (
              <Card className="border-0 shadow-none">
                <CardHeader className="px-0 pt-0">
                  <CardTitle className="flex items-center gap-2 text-lg text-primary">
                    <CreditCard className="h-5 w-5" />
                    {t('payment.title')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-0">
                  <Elements stripe={stripePromise} options={{ clientSecret }}>
                    <PaymentForm
                      orderId={pendingOrderId}
                      formattedAmount={money(total)}
                    />
                  </Elements>
                </CardContent>
              </Card>
            )}

          </div>

          {/* 右侧：订单摘要 */}
          <div className="min-w-0 lg:col-span-1">
            <div className="sticky top-24">
              <Card className="border-0 shadow-none">
                <CardHeader className="px-0 pt-0">
                  <CardTitle className="text-lg">{t('summary.title')}</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {t('summary.itemsCount', { count: items.reduce((sum, item) => sum + item.quantity, 0) })}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4 px-0">
                  {/* 商品列表 */}
                  <div className="max-h-72 divide-y overflow-y-auto">
                    {items.map((item, index) => (
                      <div key={item.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                        <div className="relative grid h-22 w-21 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted">
                          {item.image ? <Image src={item.image} alt="" fill sizes="84px" className="object-cover" />
                            : <ShoppingBag aria-hidden className="size-5 text-muted-foreground" />}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 text-sm [overflow-wrap:anywhere]">
                          <p className="font-semibold">{item.name}</p>
                          {!resumeOrderId && !!item.attributes?.length && (
                            <p className="text-xs text-muted-foreground">{item.attributes.map(a => `${a.name}: ${a.value}`).join(', ')}</p>
                          )}
                          <div className="flex flex-wrap justify-between gap-2">
                            <span className="text-muted-foreground">{t('summary.quantityLabel', { count: item.quantity })}</span>
                            <span className="font-semibold tabular-nums">
                              {item.currency ? formatCurrency((quote?.prices[index]?.unitPrice ?? item.price) * item.quantity, item.currency, {}, format) : '—'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <Separator />

                  {/* 价格明细 */}
                  <div className="space-y-2">
                    {!serverTotals && !quote && <p>{t('quote.estimate')}</p>}
                    {discount > 0 && (
                      <div className="flex justify-between text-sm text-emerald-700">
                        <span>{t('summary.discount')}</span>
                        <span>-{money(discount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">{t('summary.subtotal')}</span>
                      <span>
                        {money(displayedTotals.subtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">{t('summary.shipping')}</span>
                      <span>
                        {serverTotals || quote ? money(displayedTotals.shipping) : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">{t('summary.tax')}</span>
                      <span>
                        {serverTotals || quote ? money(displayedTotals.tax) : '—'}
                      </span>
                    </div>
                    {displayedTotals.duty > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">{t('summary.duty')}</span>
                        <span>{money(displayedTotals.duty)}</span>
                      </div>
                    )}
                    {displayedTotals.insurance > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">{t('summary.insurance')}</span>
                        <span>{money(displayedTotals.insurance)}</span>
                      </div>
                    )}
                    <Separator />
                    <div className="flex justify-between text-lg font-bold">
                      <span>{t('summary.total')}</span>
                      <span>
                        {money(total)}
                      </span>
                    </div>
                  </div>

                  {/* 安全提示 */}
                  <div className="rounded-xl bg-primary/5 p-3 text-sm text-primary">
                    <div className="flex items-center gap-2">
                      <Lock className="h-4 w-4" />
                      <span>{t('summary.securePayment')}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 支付表单组件
function PaymentForm({
  orderId,
  formattedAmount,
}: {
  orderId: string;
  formattedAmount: string;
}) {
  const router = useRouter();
  const resultUrl = `/checkout/success?orderId=${encodeURIComponent(orderId)}`;
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  const { t } = useStaticTranslations('checkout');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements || processing) return;

    setProcessing(true);

    try {
      const { error } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: new URL(resultUrl, window.location.origin).href,
        },
        redirect: 'if_required',
      });

      if (error && ['card_error', 'validation_error'].includes(error.type)) {
        toast.error(error.message || t('toast.paymentFailed'));
        setProcessing(false);
        return;
      }
    } catch {
      // Communication failure does not prove the payment failed. Query instead of charging again.
    }
    router.replace(resultUrl);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      <Button
        type="submit"
        className="h-auto min-h-12 w-full rounded-xl whitespace-normal"
        size="lg"
        disabled={!stripe || processing}
      >
        {processing
          ? t('payment.processing')
          : t('payment.payAmount', {
              amount: formattedAmount,
            })}
      </Button>
    </form>
  );
}
