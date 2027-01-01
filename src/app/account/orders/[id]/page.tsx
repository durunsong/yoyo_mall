'use client';
import { OrderReturns, type ReturnView, type Policy } from '@/components/order-returns';
import { ShipmentProgress } from '@/components/shipment-progress';
import type { ProgressEvent } from '@/lib/shipment-tracking';
import { LaneDetails, PolicyDetails, type Totals } from '@/components/cart/delivery-estimate';

import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

import { useFooterConfig } from '@/hooks/use-footer-config';
import { formatCurrency } from '@/lib/currency';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ArrowLeft, CheckCircle, Clock, MapPin, Package, RefreshCw, Truck, XCircle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { normalizeMoney } from '@/lib/money';

type OrderDetail = {
  returns?: ReturnView[];
  returnPolicies?: Policy[];
  id: string;
  orderNumber: string;
  status: string;
  currency: string;
  createdAt: string;
  subtotal: number | string;
  taxAmount: number | string;
  policySnapshot?: Totals['policy'] | null;
  laneSnapshot?:Totals['lane']|null;
  shippingAmount: number | string;
  discountAmount: number | string;
  dutyAmount: number | string;
  insuranceAmount: number | string;
  totalAmount: number | string;
  items: Array<{
    id: string;
    quantity: number;
    unitPrice: number | string;
    displayName: string | null;
    product: { id: string; name: string; images?: Array<{ url: string; alt?: string | null }> } | null;
    variant?: { name: string; sku?: string; attributes?: Array<{ name: string; value: string }> } | null;
  }>;
  shippingAddressSource: 'snapshot' | 'addressBook' | 'missing';
  shippingAddress?: {
    email?: string;
    firstName?: string | null;
    lastName?: string | null;
    addressLine1?: string | null;
    addressLine2?: string | null;
    city?: string | null;
    state?: string | null;
    postalCode?: string | null;
    country?: string | null;
    phone?: string | null;
  } | null;
  payments?: Array<{ id: string; status: string; amount: number | string; currency: string; createdAt: string }>;
  shipments?: Array<{ events?: ProgressEvent[]; id: string; status: string; trackingNumber?: string | null; carrier?: string | null; deliveredAt?: string | null }>;
};

function statusIcon(status: string) {
  if (status === 'DELIVERED') return <CheckCircle className="h-5 w-5" />;
  if (status === 'CANCELLED' || status === 'REFUNDED') return <XCircle className="h-5 w-5" />;
  if (status === 'SHIPPED' || status === 'PROCESSING') return <Truck className="h-5 w-5" />;
  return <Clock className="h-5 w-5" />;
}

export default function OrderDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { data: session, status: sessionStatus } = useSession();
  const { data: footer } = useFooterConfig();
  const contact = footer?.contacts.find(row => ['email', 'phone'].includes(row.type));
  const { t, locale } = useStaticTranslations('orders');
  const orderId = typeof params?.id === 'string' ? params.id : '';
  const query = useSearchParams()?.toString();
  const listHref = `/account/orders${query ? `?${query}` : ''}#order-${encodeURIComponent(orderId)}`;
  const key = JSON.stringify([session?.user?.id, orderId]);
  const [result, setResult] = useState<{ key: string; order: OrderDetail }>();
  const order = sessionStatus === 'authenticated' && result?.key === key ? result.order : null;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadOrder = useCallback(async (signal?: AbortSignal) => {
    if (!orderId) return;
    setLoading(true);
    setError(false);
    try {
      const response = await fetch(`/api/orders/${orderId}`, { cache: 'no-store', signal });
      const payload = await response.json();
      if (!response.ok || !payload.success || !payload.data) throw new Error('ORDER_LOAD_FAILED');
      if (!signal?.aborted) setResult({ key, order: payload.data });
    } catch (loadError) {
      if (signal?.aborted) return;
      console.error('Failed to load order detail:', loadError);
      setError(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [orderId, key]);

  useEffect(() => {
    if (sessionStatus === 'unauthenticated') {
      router.push('/');
      return;
    }
    const controller = new AbortController();
    if (sessionStatus === 'authenticated') void loadOrder(controller.signal);
    return () => controller.abort();
  }, [loadOrder, router, sessionStatus]);

  const statusLabel = useMemo(() => {
    if (!order) return '';
    return t(`status.${order.status.toLowerCase()}`);
  }, [order, t]);

  if (sessionStatus === 'loading' || loading) {
    return (
      <LoadingRegion className="container mx-auto max-w-5xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Skeleton className="h-10 w-24" /><Skeleton className="h-5 w-28" />
        </div>
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Skeleton className="h-5 w-52" />
            <Skeleton className="mt-1 mb-2 h-9 w-40" />
            <Skeleton className="h-5 w-60" />
          </div>
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            <Card>
              <CardHeader><Skeleton className="h-5 w-28" /></CardHeader>
              <CardContent className="space-y-4">
                {[0, 1].map(i => (
                  <div key={i} className="flex gap-4">
                    <Skeleton className="size-20 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <Skeleton className="h-6 w-3/4" />
                      <Skeleton className="h-5 w-1/3" />
                    </div>
                    <Skeleton className="h-6 w-16" />
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><Skeleton className="h-5 w-28" /></CardHeader>
              <CardContent className="space-y-1">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-1/2" />
              </CardContent>
            </Card>
          </div>
          <Card className="h-fit">
            <CardHeader><Skeleton className="h-5 w-32" /></CardHeader>
            <CardContent className="space-y-3">
              {[0, 1, 2, 3].map(i => (
                <div key={i} className="flex justify-between gap-2">
                  <Skeleton className="h-5 w-20" /><Skeleton className="h-5 w-16" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </LoadingRegion>
    );
  }

  if (error || !order) {
    return (
      <div className="container mx-auto max-w-xl px-4 py-16 text-center">
        <Package className="mx-auto h-12 w-12 text-muted-foreground" />
        <h1 className="mt-4 text-xl font-semibold">{t('detail.loadFailed')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('detail.loadFailedDescription')}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={() => void loadOrder()}><RefreshCw className="mr-2 h-4 w-4" />{t('detail.retry')}</Button>
          <Button variant="outline" asChild><Link href={listHref}>{t('detail.backToOrders')}</Link></Button>
        </div>
      </div>
    );
  }

  const money = (value: number | string) => formatCurrency(normalizeMoney(value), order.currency);
  const address = order.shippingAddress;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => router.back()}><ArrowLeft className="mr-2 h-4 w-4" />{t('detail.back')}</Button>
        <Link href={listHref} className="text-sm font-medium text-primary hover:underline">{t('detail.backToOrders')}</Link>
      </div>

      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{t('order.orderNumber', { number: order.orderNumber })}</p>
          <h1 className="mt-1 text-3xl font-bold text-foreground">{t('detail.title')}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t('order.createdAt', { time: new Date(order.createdAt).toLocaleString(locale) })}</p>
        </div>
        <Badge className="flex items-center gap-2 px-3 py-1.5 text-sm">{statusIcon(order.status)}{statusLabel}</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>{t('detail.itemsTitle')}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {order.items.map((item) => (
                <div key={item.id} className="flex gap-4">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                    {item.product?.images?.[0]?.url ? <img src={item.product.images[0].url} alt={item.product.images[0].alt || item.product.name} className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    {item.product ? <Link href={`/products/${item.product.id}`} className="line-clamp-2 font-medium hover:text-primary">{item.displayName || item.product.name}</Link> :
                      <span className="font-medium">{item.displayName || t('detail.unknownProduct')}</span>}
                    {item.variant?.name && <p className="mt-1 text-sm text-muted-foreground">{item.variant.name} {item.variant.sku}
                      {item.variant.attributes?.map(a => ` · ${a.name}: ${a.value}`)}</p>}
                    <p className="mt-1 text-sm text-muted-foreground">{t('order.quantity', { count: item.quantity })}</p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">{money(normalizeMoney(item.unitPrice) * item.quantity)}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <OrderReturns order={order} refresh={loadOrder}/>
          {order.shippingAddressSource === 'missing' && <p>{t('detail.missing')}</p>}
          {address && (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><MapPin className="h-5 w-5" />{t('detail.shippingTitle')}</CardTitle></CardHeader>
              <CardContent className="text-sm leading-6 text-muted-foreground">
                {order.shippingAddressSource === 'addressBook' && <p>{t('detail.legacy')}</p>}
                {address.email && <p className="break-all">{address.email}</p>}
                <p className="font-medium text-foreground">{address.firstName} {address.lastName}</p>
                <p>{address.addressLine1}{address.addressLine2 ? `, ${address.addressLine2}` : ''}</p>
                <p>{address.city}, {address.state} {address.postalCode}</p>
                <p>{address.country}{address.phone ? ` · ${address.phone}` : ''}</p>
              </CardContent>
            </Card>
          )}

          {order.shipments?.length ? (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Truck className="h-5 w-5" />{t('detail.shipmentTitle')}</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                {order.shipments.map((shipment) => <div key={shipment.id} className="flex flex-wrap justify-between gap-2"><span>{t(`detail.shipmentStatus.${(shipment.events?.[0]?.stage ?? shipment.status).toLowerCase()}`)}</span><span className="text-muted-foreground">{shipment.carrier || ''}{shipment.trackingNumber ? ` · ${shipment.trackingNumber}` : t('detail.noTracking')}</span><ShipmentProgress shipment={shipment}/></div>)}
              </CardContent>
            </Card>
          ) : ['SHIPPED','DELIVERED'].includes(order.status) ? <p>{t('detail.noTracking')}</p> : null}
          {contact ? <a className="inline-flex py-3 underline" href={contact.type === 'email' ? `mailto:${contact.value}?subject=${encodeURIComponent(order.orderNumber)}` : `tel:${contact.value}`}>
            {t('detail.contactOrder')} · {order.orderNumber}
          </a> : <p className="text-muted-foreground text-sm">{t('detail.noContact')}</p>}
        </div>

        <Card className="h-fit lg:sticky lg:top-24">
          <CardHeader><CardTitle>{t('detail.summaryTitle')}</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">{t('summary.subtotal')}</span><span>{money(order.subtotal)}</span></div>
            <LaneDetails lane={order.laneSnapshot}/>
            <PolicyDetails policy={order.policySnapshot}/>
            <div className="flex justify-between"><span className="text-muted-foreground">{t('summary.shipping')}</span><span>{money(order.shippingAmount)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">{t('summary.tax')}</span><span>{money(order.taxAmount)}</span></div>
            {normalizeMoney(order.dutyAmount) > 0 && <div className="flex justify-between"><span className="text-muted-foreground">{t('summary.duty')}</span><span>{money(order.dutyAmount)}</span></div>}
            {normalizeMoney(order.insuranceAmount) > 0 && <div className="flex justify-between"><span className="text-muted-foreground">{t('summary.insurance')}</span><span>{money(order.insuranceAmount)}</span></div>}
            {normalizeMoney(order.discountAmount) > 0 && <div className="flex justify-between text-emerald-700"><span>{t('summary.discount')}</span><span>-{money(order.discountAmount)}</span></div>}
            <Separator />
            <div className="flex justify-between text-lg font-bold"><span>{t('summary.total')}</span><span>{money(order.totalAmount)}</span></div>
            {order.payments?.[0] && <p className="pt-2 text-xs text-muted-foreground">{t('detail.paymentStatus')}: {t(`detail.payment.${order.payments[0].status.toLowerCase()}`)}</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
