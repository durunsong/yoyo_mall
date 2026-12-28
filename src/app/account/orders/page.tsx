/**
 * 用户订单列表页面
 * 展示用户的所有订单，支持筛选和查看详情
 */

'use client';

import { formatCurrency } from '@/lib/currency';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  Package,
  ChevronRight,
  Search,
  Clock,
  CheckCircle,
  XCircle,
  Truck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { normalizeMoney } from '@/lib/money';

interface Order {
  id: string;
  orderNumber: string;
  payments?: { status: string }[];
  status: string;
  totalAmount: number;
  currency: string;
  createdAt: string;
  items: {
    id: string;
    quantity: number;
    unitPrice: number;
    displayName: string | null;
    reviewHref: string | null;
    product: null | {
      id: string;
      name: string;
      images: { url: string; alt: string }[];
    };
  }[];
}

// 前端展示用的订单状态列表，需与后端保持一致
const ORDER_STATUS_LIST = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'] as const;

export default function OrdersPage() {
  const router = useRouter();
  const { t, locale } = useStaticTranslations('orders');
  const { data: session, status } = useSession();

  const params = useSearchParams();
  const statusFilter = ORDER_STATUS_LIST.find(value => value === params?.get('status')) ?? 'all';
  const query = params?.get('search')?.trim().slice(0,120) ?? '';
  const rawPage = Number(params?.get('page'));
  const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 21474836 ? rawPage : 1;
  const [searchQuery, setSearchQuery] = useState(query);
  useEffect(() => setSearchQuery(query), [query]);
  const route = (nextPage: number, filter: string = statusFilter, search = query) => {
    const next = new URLSearchParams();
    if (filter !== 'all') next.set('status', filter);
    if (search) next.set('search', search);
    if (nextPage > 1) next.set('page', String(nextPage));
    return '/account/orders' + (next.size ? `?${next}` : '');
  };
  const href = route(page);
  const owner = session?.user?.id;
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify([owner, href, retry]);
  const [result, setResult] = useState<{
    key: string; owner: string; orders: Order[]; counts: Record<string, number>; pages: number; error?: boolean;
  }>();
  const current = result?.key === key ? result : undefined;
  const listLoading = !current;
  const statusCounts = { all: 0, PENDING: 0, CONFIRMED: 0, PROCESSING: 0, SHIPPED: 0, DELIVERED: 0, CANCELLED: 0, REFUNDED: 0,
    ...(result?.owner === owner ? result?.counts : {}) };
  const orders = current?.orders ?? [];
  const detailHref = (id: string) => `/account/orders/${id}${href.slice('/account/orders'.length)}`;
  function remember(id: string) {
    window.history.replaceState(window.history.state, '', `${href}#order-${encodeURIComponent(id)}`);
  }

  // 检查登录状态
  useEffect(() => {
    if (status === 'loading') return;
    if (!session) {
      router.push('/');
    }
  }, [session, status, router]);

  useEffect(() => {
    if (!owner || status !== 'authenticated') return;
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    fetch(href.replace('/account/', '/api/'), { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok || !payload.success) throw Error('ORDER_LIST_FAILED');
        if (!active) return;
        const rows = payload.data.map((order: Order) => ({
          ...order, totalAmount: normalizeMoney(order.totalAmount),
          items: order.items.map(item => ({ ...item, unitPrice: normalizeMoney(item.unitPrice) })),
        }));
        setResult({ key, owner, orders: rows, counts: payload.counts, pages: payload.pagination.totalPages });
      })
      .catch(() => {
        if (active) setResult({ key, owner, error: true, orders: [], counts: {}, pages: 0 });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [href, key, owner, status]);

  useEffect(() => {
    if (current && window.location.hash.startsWith('#order-')) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: 'center' });
    }
  }, [current]);

  // 订单状态颜色
  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PENDING: 'bg-yellow-100 text-yellow-800',
      CONFIRMED: 'bg-blue-100 text-blue-800',
      PROCESSING: 'bg-purple-100 text-purple-800',
      SHIPPED: 'bg-indigo-100 text-indigo-800',
      DELIVERED: 'bg-green-100 text-green-800',
      CANCELLED: 'bg-red-100 text-red-800',
      REFUNDED: 'bg-gray-100 text-gray-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  // 订单状态图标
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Clock className="h-4 w-4" />;
      case 'SHIPPED':
        return <Truck className="h-4 w-4" />;
      case 'DELIVERED':
        return <CheckCircle className="h-4 w-4" />;
      case 'CANCELLED':
      case 'REFUNDED':
        return <XCircle className="h-4 w-4" />;
      default:
        return <Package className="h-4 w-4" />;
    }
  };

  // 多语言状态名称映射
  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'PENDING':
        return t('status.pending');
      case 'PROCESSING':
        return t('status.processing');
      case 'SHIPPED':
        return t('status.shipped');
      case 'DELIVERED':
        return t('status.delivered');
      case 'CONFIRMED':
        return t('status.confirmed');
      case 'CANCELLED':
        return t('status.cancelled');
      case 'REFUNDED':
        return t('status.refunded');
      default:
        return status;
    }
  };

  const showInitialLoading = status === 'loading' || (!!owner && result?.owner !== owner);

  // 初次加载时显示整页骨架屏
  if (showInitialLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="container mx-auto px-4 py-8">
          {/* 标题骨架 */}
          <div className="mb-8">
            <div className="skeleton-wave mb-2 h-9 w-32 rounded" />
            <div className="skeleton-wave h-5 w-64 rounded" />
          </div>

          {/* 搜索栏骨架 */}
          <div className="mb-6">
            <div className="skeleton-wave h-10 w-full max-w-md rounded" />
          </div>

          {/* 标签页骨架 */}
          <div className="skeleton-wave mb-6 h-10 w-full max-w-2xl rounded" />

          {/* 订单列表骨架 */}
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i}>
                <CardHeader className="bg-gray-50 py-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-2">
                      <div className="skeleton-wave h-5 w-48 rounded" />
                      <div className="skeleton-wave h-4 w-40 rounded" />
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="space-y-2">
                        <div className="skeleton-wave h-4 w-16 rounded" />
                        <div className="skeleton-wave h-6 w-20 rounded" />
                      </div>
                      <div className="skeleton-wave h-9 w-24 rounded" />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="space-y-3">
                    {Array.from({ length: 2 }).map((_, j) => (
                      <div key={j} className="flex gap-4">
                        <div className="skeleton-wave h-16 w-16 rounded-md" />
                        <div className="flex flex-1 items-center justify-between">
                          <div className="space-y-2">
                            <div className="skeleton-wave h-4 w-32 rounded" />
                            <div className="skeleton-wave h-3 w-20 rounded" />
                          </div>
                          <div className="skeleton-wave h-5 w-16 rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex gap-2">
                    <div className="skeleton-wave h-9 w-24 rounded" />
                    <div className="skeleton-wave h-9 w-24 rounded" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        {/* 标题区域，多语言展示页面主标题与副标题 */}
        <div className="mb-8">
          <h1 className="mb-2 text-3xl font-bold text-gray-900">{t('title')}</h1>
          <p className="text-gray-600">{t('subtitle')}</p>
        </div>

        {/* 搜索和筛选 */}
        <form className="mb-6 flex flex-wrap items-center gap-3" onSubmit={event => {
          event.preventDefault(); router.push(route(1, statusFilter, searchQuery.trim()));
        }}>
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              aria-label={t('search.placeholder')}
              maxLength={120}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('search.placeholder')}
              className="pl-9"
            />
          </div>
          <Button type="submit">{t('search.submit')}</Button>
          <Button type="button" variant="outline" onClick={() => { setSearchQuery(''); router.push(route(1, 'all', '')); }}>{t('search.reset')}</Button>
          <p className="basis-full text-sm text-muted-foreground">{t('search.scope')}</p>
        </form>

        {/* 状态标签 */}
        <Tabs value={statusFilter} onValueChange={value => router.push(route(1, value))} className="mb-6 overflow-x-auto">
          <TabsList>
            <TabsTrigger value="all">
              {t('tabs.all', { count: statusCounts.all })}
            </TabsTrigger>
            <TabsTrigger value="PENDING">
              {t('tabs.pending', { count: statusCounts.PENDING })}
            </TabsTrigger>
            <TabsTrigger value="CONFIRMED">
              {t('tabs.confirmed', { count: statusCounts.CONFIRMED })}
            </TabsTrigger>
            <TabsTrigger value="PROCESSING">
              {t('tabs.processing', { count: statusCounts.PROCESSING })}
            </TabsTrigger>
            <TabsTrigger value="SHIPPED">
              {t('tabs.shipped', { count: statusCounts.SHIPPED })}
            </TabsTrigger>
            <TabsTrigger value="DELIVERED">
              {t('tabs.delivered', { count: statusCounts.DELIVERED })}
            </TabsTrigger>
            <TabsTrigger value="CANCELLED">
              {t('tabs.cancelled', { count: statusCounts.CANCELLED })}
            </TabsTrigger>
            <TabsTrigger value="REFUNDED">
              {t('tabs.refunded', { count: statusCounts.REFUNDED })}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* 订单列表 */}
        {listLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Card key={index} className="overflow-hidden">
                <CardHeader className="bg-gray-50 py-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-2">
                      <div className="skeleton-wave h-4 w-40 rounded" />
                      <div className="skeleton-wave h-3 w-32 rounded" />
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="space-y-2 text-right">
                        <div className="skeleton-wave h-3 w-20 rounded" />
                        <div className="skeleton-wave h-6 w-24 rounded" />
                      </div>
                      <div className="skeleton-wave h-9 w-24 rounded" />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 p-6">
                  {Array.from({ length: 2 }).map((_, itemIndex) => (
                    <div key={itemIndex} className="flex gap-4">
                      <div className="skeleton-wave h-16 w-16 rounded-md" />
                      <div className="flex flex-1 items-center justify-between">
                        <div className="space-y-2">
                          <div className="skeleton-wave h-4 w-32 rounded" />
                          <div className="skeleton-wave h-3 w-24 rounded" />
                        </div>
                        <div className="skeleton-wave h-4 w-16 rounded" />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : current?.error ? (
          <div role="alert" className="space-y-3 py-8 text-center">
            <p>{t('toast.loadFailed')}</p>
            <Button onClick={() => setRetry(n => n + 1)}>{t('detail.retry')}</Button>
          </div>
        ) : orders.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <Package className="mx-auto mb-4 h-16 w-16 text-gray-400" />
              <h3 className="mb-2 text-lg font-semibold text-gray-900">{query || page > 1 || statusFilter !== 'all' ? t('search.none') : t('empty.title')}</h3>
              {!query && page === 1 && statusFilter === 'all' && <p className="mb-6 text-gray-600">{t('empty.description')}</p>}
              <Link href="/products">
                <Button>{t('empty.cta')}</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <Card id={`order-${order.id}`} key={order.id} className="overflow-hidden">
                <CardHeader className="bg-gray-50 py-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="mb-1 flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900">
                          {t('order.orderNumber', { number: order.orderNumber })}
                        </span>
                        <Badge className={getStatusColor(order.status)}>
                          <span className="flex items-center gap-1">
                            {getStatusIcon(order.status)}
                            {getStatusLabel(order.status)}
                          </span>
                        </Badge>
                      </div>
                      <p className="text-sm text-gray-600">
                        {t('order.createdAt', {
                          time: new Date(order.createdAt).toLocaleString(locale),
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-sm text-gray-600">{t('order.totalLabel')}</p>
                        <p className="text-lg font-bold text-gray-900">
                          {formatCurrency(order.totalAmount, order.currency)}
                        </p>
                      </div>
                      <Link href={detailHref(order.id)} onClick={() => remember(order.id)}>
                        <Button variant="outline" size="sm" className="gap-1">
                          {t('order.viewDetail')}
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="space-y-3">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex gap-4">
                        <div className="relative h-16 w-16 overflow-hidden rounded-md bg-gray-100">
                          <Image
                            src={
                              item.product?.images?.[0]?.url ||
                              'https://via.placeholder.com/64'
                            }
                            alt={item.displayName ?? t('detail.unknownProduct')}
                            fill
                            className="object-cover"
                          />
                        </div>
                        <div className="flex flex-1 items-center justify-between">
                          <div>
                            <p className="font-medium text-gray-900 line-clamp-1">
                              {item.displayName ?? t('detail.unknownProduct')}
                            </p>
                            <p className="text-sm text-gray-600">
                              {t('order.quantity', { count: item.quantity })}
                            </p>
                            {item.reviewHref && (
                              <Link href={item.reviewHref} className="text-sm text-primary underline" aria-label={`${t('actions.reviewProduct')}: ${item.displayName}`}>
                                {t('actions.reviewProduct')}
                              </Link>
                            )}
                          </div>
                          <p className="font-medium text-gray-900">
                            {formatCurrency(item.unitPrice * item.quantity, order.currency)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 订单操作按钮 */}
                  <div className="mt-4 flex gap-2">
                    {order.status === 'PENDING' && (order.payments?.some(row => row.status === 'PROCESSING') ? (
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/checkout/success?orderId=${order.id}`}>{t('actions.checkPayment')}</Link>
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/checkout?orderId=${order.id}`}>
                          {t('actions.payNow')}
                        </Link>
                      </Button>
                    ))}
                    {order.status === 'SHIPPED' && (
                      <Button variant="outline" size="sm" asChild>
                        <Link href={detailHref(order.id)} onClick={() => remember(order.id)}>
                          {t('actions.trackShipment')}
                        </Link>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        {current && !current.error && <PaginationControls currentPage={page} totalPages={current.pages}
          hrefForPage={n => route(n)} onPageChange={n => router.push(route(n))} />}
      </div>
    </div>
  );
}
