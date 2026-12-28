/**
 * 结算页面
 * 完整的订单结算流程：地址选择 → 支付方式 → 订单确认 → 支付
 */

'use client';

import { useState, useEffect } from 'react';
import { shippingSchema, type ShippingAddress, type Destination } from '@/lib/shipping-address';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { useSession } from 'next-auth/react';
import {
  CreditCard,
  MapPin,
  Check,
  ChevronRight,
  Lock,
  Package,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useStaticTranslations } from '@/hooks/use-i18n';
import type { CartItem } from '@/types';
import { QuoteBreakdown } from '@/components/cart/delivery-estimate';
import { CartStatus } from '@/components/cart/cart-sync';
import { verifyCheckoutCart, withCartLock } from '@/lib/cart/sync';
import { useCartStore } from '@/store/cart-store';
import { formatCurrency, cartCurrency } from '@/lib/currency';
import { toast } from 'sonner';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { calculateCheckoutTotals } from '@/lib/pricing';

type Quote = ReturnType<typeof calculateCheckoutTotals> & {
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
  const { t } = useStaticTranslations('checkout');
  const { data: session, status } = useSession();
  const {
    items: cartItems,
    syncStatus,
    owner,
    clearCart,
    coupon: appliedCoupon,
    clearCoupon,
  } = useCartStore();

  const [orderItems, setOrderItems] = useState<CartItem[] | null>(null);
  const items = orderItems ?? cartItems;
  const cartReady = syncStatus === 'ready' && owner === session?.user?.id;
  const [currentStep, setCurrentStep] = useState<CheckoutStep>(CheckoutStep.SHIPPING);
  const [clientSecret, setClientSecret] = useState('');
  const [shippingAddressId, setShippingAddressId] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reload, setReload] = useState(0);
  const [setDefault, setDefaultIntent] = useState(false);
  const [invalidField, setInvalidField] = useState('');
  const [source, setSource] = useState('snapshot');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [creatingCheckout, setCreatingCheckout] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);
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
  const [orderResult, setOrderResult] = useState<{
    id: string;
    orderNumber: string;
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
        setLoadStatus('ready');
      }).catch(() => { if (!controller.signal.aborted) setLoadStatus('error'); });
    return () => controller.abort();
  }, [email, status, resumeOrderId, reload]);
  const currency = serverTotals?.currency ?? cartCurrency(items);
  const money = (amount: number) => currency ? formatCurrency(amount, currency) : '—';

  useEffect(() => {
    if (!resumeOrderId || status !== 'authenticated') return;
    let active = true;

    const resumePendingOrder = async () => {
      try {
        const response = await fetch(`/api/orders/${resumeOrderId}`, { cache: 'no-store' });
        const payload = await response.json();
        const pendingOrder = payload?.data;
        if (!response.ok || !payload?.success || !pendingOrder || pendingOrder.status !== 'PENDING') {
          throw new Error(t('toast.orderNotResumable'));
        }

        if (!active) return;
        setPendingOrderId(pendingOrder.id);
        setSource(pendingOrder.shippingAddressSource);
        setShippingAddress(toForm(pendingOrder.shippingAddress, ''));
        setOrderItems(pendingOrder.items.map((item: any) => ({
            id: item.id,
            productId: item.productId,
            quantity: Number(item.quantity),
            price: Number(item.unitPrice),
            currency: pendingOrder.currency,
            name: item.product?.name ?? item.productSnapshot?.name ?? t('detail.unknownProduct'),
            image: item.product?.images?.[0]?.url ?? item.productSnapshot?.image ?? '',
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
    shippingAddressId: shippingAddressId ?? undefined, shippingAddress, setDefault,
    paymentMethod: 'CREDIT_CARD', couponCode: couponCode.trim() || undefined,
  });
  const quote = !pendingOrderId && review?.selection === selection ? review.quote : undefined;
  const displayedTotals = serverTotals ?? quote ?? calculateCheckoutTotals({ subtotal, shipping: 0, tax: 0 });
  const { discount, total } = displayedTotals;

  // 进入支付步骤
  const handleProceedToPayment = async () => {
    if (creatingCheckout || (!pendingOrderId && !cartReady)) return;
    if (!currency) return toast.error(t('currencyMismatch'));
    if (!pendingOrderId) {
      if (!destination) return reportInvalid('country');
      const parsed = shippingSchema.safeParse(shippingAddress);
      if (!parsed.success) return reportInvalid(String(parsed.error.issues[0].path[0]));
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
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...JSON.parse(selection), quoteId: quote?.id }),
          });
        });

        const orderData = await orderResponse.json();
        if (!orderResponse.ok || !orderData.success || !orderData.data?.id) {
          if (orderData.quote) {
            setReview({ selection, quote: orderData.quote, previous: review?.quote.total });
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
          if (orderData.error === 'INVALID_SHIPPING') return reportInvalid(orderData.field || 'country');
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
        body: JSON.stringify({ orderId }),
      });

      const data = await response.json();
      
      if (response.ok && data.success && data.data?.clientSecret) {
        if (['processing', 'succeeded', 'requires_capture'].includes(data.data.stripeStatus)) {
          router.replace(`/account/orders/${orderId}`);
          return;
        }
        setClientSecret(data.data.clientSecret);
        setPaymentId(data.data.paymentId ?? null);
        setPaymentIntentId(data.data.paymentIntentId ?? null);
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

  const handlePaymentSuccess = async () => {
    if (creatingOrder || !pendingOrderId || !paymentId || !paymentIntentId) return;
    try {
      setCreatingOrder(true);
      const confirmationResponse = await fetch('/api/payments/stripe/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentIntentId,
          paymentId,
        }),
      });

      const confirmationData = await confirmationResponse.json();
      if (!confirmationResponse.ok || !confirmationData.success) {
        throw new Error(t('toast.orderFailed'));
      }

      const { payment, order } = confirmationData.data;
      if (payment.status !== 'COMPLETED' || order.id !== pendingOrderId ||
          !['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(order.status)) {
        router.replace(`/account/orders/${pendingOrderId}`);
        return;
      }
      toast.success(t('toast.paymentSuccess'));
      setOrderResult(order);
      setCurrentStep(CheckoutStep.REVIEW);
      clearCart();
      clearCoupon();
      await fetch('/api/cart', { method: 'DELETE' });
    } catch (error) {
      console.error('创建订单失败:', error);
      const message =
        error instanceof Error ? error.message : t('toast.orderFailed');
      toast.error(message);
      const handledError =
        error instanceof Error ? error : new Error(message);
      (handledError as any).__handled = true;
      throw handledError;
    } finally {
      setCreatingOrder(false);
    }
  };

  // 如果购物车为空，跳转回购物车
  useEffect(() => {
    if (cartReady && items.length === 0 && !pendingOrderId && !resumeLoading && !resumeOrderId) {
      router.push('/cart');
    }
  }, [cartReady, items, pendingOrderId, resumeLoading, resumeOrderId, router]);

  useEffect(() => {
    if (status === 'unauthenticated') {
      toast.error(t('toast.loginRequired'));
      router.push('/cart');
    }
  }, [status, router, t]);

  if (resumeOrderId && (resumeLoading || !pendingOrderId)) return <p role="status">{t('actions.processing')}</p>;
  if (!resumeOrderId && !pendingOrderId && !cartReady) return <CartStatus />;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        {/* 标题和步骤指示器 */}
        <div className="mb-8">
          <h1 className="mb-4 text-3xl font-bold text-gray-900">
            {t('pageTitle')}
          </h1>
          
          {/* 步骤指示器 */}
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full ${
                  currentStep === CheckoutStep.SHIPPING
                    ? 'bg-blue-600 text-white'
                    : 'bg-green-600 text-white'
                }`}
              >
                {currentStep === CheckoutStep.SHIPPING ? '1' : <Check className="h-5 w-5" />}
              </div>
              <span className="ml-2 font-medium">{t('steps.shipping')}</span>
            </div>
            <ChevronRight className="h-5 w-5 text-gray-400" />
            <div className="flex items-center">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full ${
                  currentStep === CheckoutStep.PAYMENT
                    ? 'bg-blue-600 text-white'
                    : currentStep === CheckoutStep.REVIEW
                    ? 'bg-green-600 text-white'
                    : 'bg-gray-200 text-gray-600'
                }`}
              >
                {currentStep === CheckoutStep.REVIEW ? <Check className="h-5 w-5" /> : '2'}
              </div>
              <span className={`ml-2 ${currentStep === CheckoutStep.SHIPPING ? 'text-gray-400' : 'font-medium'}`}>
                {t('steps.payment')}
              </span>
            </div>
            <ChevronRight className="h-5 w-5 text-gray-400" />
            <div className="flex items-center">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full ${
                  currentStep === CheckoutStep.REVIEW
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-600'
                }`}
              >
                3
              </div>
              <span className={`ml-2 ${currentStep === CheckoutStep.REVIEW ? 'font-medium' : 'text-gray-400'}`}>
                {t('steps.review')}
              </span>
            </div>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          {/* 左侧：表单区域 */}
          <div className="lg:col-span-2">
            {/* 配送信息 */}
            {currentStep === CheckoutStep.SHIPPING && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MapPin className="h-5 w-5" />
                    {t('shipping.title')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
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
                  ) : loadStatus === 'error' ? (
                    <Button variant="outline" onClick={() => { setLoadStatus('loading'); setReload(n => n + 1); }}>
                      {t('shipping.retry')}
                    </Button>
                  ) : loadStatus === 'loading' ? <p role="status">{t('actions.processing')}</p> : (
                    <fieldset disabled={creatingCheckout} className="grid min-w-0 gap-4 sm:grid-cols-2">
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
                          {destinations.map(d => <option key={d.countryCode} value={d.countryCode}>{d.countryName} ({d.countryCode})</option>)}
                        </select>
                        {!destinations.length && <p role="alert">{t('shipping.unsupported')}</p>}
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

                  {quote && <div role="status" className="space-y-1 rounded-lg border p-4">
                    {review?.previous !== undefined && <p className="font-medium">{t('quote.changed', { amount: money(review.previous) })}</p>}
                    <p>{quote.delivery} · {t('quote.expires', { time: new Date(quote.expiresAt).toLocaleTimeString() })}</p>
                    <QuoteBreakdown totals={quote} />
                  </div>}
                  <Button
                    className="w-full"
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
                </CardContent>
              </Card>
            )}

            {/* 支付方式 */}
            {currentStep === CheckoutStep.PAYMENT && clientSecret && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CreditCard className="h-5 w-5" />
                    {t('payment.title')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Elements stripe={stripePromise} options={{ clientSecret }}>
                    <PaymentForm
                      onSuccess={handlePaymentSuccess}
                      formattedAmount={money(total)}
                      creatingOrder={creatingOrder}
                    />
                  </Elements>
                </CardContent>
              </Card>
            )}

            {/* 订单确认 */}
            {currentStep === CheckoutStep.REVIEW && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="h-5 w-5" />
                    {t('review.title')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="rounded-lg bg-green-50 p-4 text-green-800">
                      <div className="flex items-center gap-2">
                        <Check className="h-5 w-5" />
                        <span className="font-medium">{t('review.successTitle')}</span>
                      </div>
                      <p className="mt-2 text-sm">
                        {orderResult
                          ? `${t('review.successDescription')} · ${t('review.orderNumberLabel') || '订单号'} ${orderResult.orderNumber}`
                          : t('review.successDescription')}
                      </p>
                    </div>
                    <Button
                      className="w-full"
                      size="lg"
                      onClick={() =>
                        router.push(
                          orderResult
                            ? `/account/orders/${orderResult.id}`
                            : '/account/orders',
                        )
                      }
                    >
                      {t('review.viewOrders')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* 右侧：订单摘要 */}
          <div className="lg:col-span-1">
            <div className="sticky top-4">
              <Card>
                <CardHeader>
                  <CardTitle>{t('summary.title')}</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {t('summary.itemsCount', { count: items.length })}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* 商品列表 */}
                  <div className="max-h-64 space-y-3 overflow-y-auto">
                    {items.map((item, index) => (
                      <div key={item.id} className="flex gap-3">
                        <div className="relative h-16 w-16 overflow-hidden rounded-md bg-gray-100">
                          <Image
                            src={item.image || 'https://via.placeholder.com/64'}
                            alt={item.name}
                            fill
                            className="object-cover"
                          />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-gray-900 line-clamp-1">
                            {item.name}
                          </p>
                          <p className="text-sm text-gray-600">
                            {t('summary.quantityLabel', { count: item.quantity })}
                          </p>
                          <p className="text-sm font-medium">
                            {item.currency ? formatCurrency((quote?.prices[index]?.unitPrice ?? item.price) * item.quantity, item.currency) : '—'}
                          </p>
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
                  <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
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
  onSuccess,
  formattedAmount,
  creatingOrder,
}: {
  onSuccess: () => Promise<void>;
  formattedAmount: string;
  creatingOrder: boolean;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  const { t } = useStaticTranslations('checkout');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements) return;

    setProcessing(true);

    try {
      const { error } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}/checkout/success`,
        },
        redirect: 'if_required',
      });

      if (error) {
        toast.error(error.message || t('toast.paymentFailed'));
      } else {
        await onSuccess();
      }
    } catch (error) {
      console.error('Payment processing failed:', error);
      if (!(error as any)?.__handled) {
        toast.error(
          error instanceof Error
            ? error.message
            : t('toast.paymentProcessingFailed'),
        );
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={!stripe || processing || creatingOrder}
      >
        {processing || creatingOrder
          ? t('payment.processing')
          : t('payment.payAmount', {
              amount: formattedAmount,
            })}
      </Button>
    </form>
  );
}
