/**
 * 用户账户中心主页
 * 展示用户信息概览和快捷入口
 */

'use client';

import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  Pencil,
  Package,
  MapPin,
  Heart,
  Settings,
  ShoppingBag,
  Clock,
  CheckCircle,
  Truck,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useStaticTranslations } from '@/hooks/use-i18n';
import type { AccountStats } from '@/lib/account/stats';

interface RecentOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalAmount: string;
  currency: string;
  createdAt: string;
}

export default function AccountPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const { t } = useStaticTranslations('account');
  const { t: tOrders } = useStaticTranslations('orders');

  const [stats, setStats] = useState<AccountStats>({
    totalOrders: 0,
    pendingOrders: 0,
    shippedOrders: 0,
    completedOrders: 0,
    wishlistCount: 0,
    addressCount: 0,
  });
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);

  // 检查登录状态
  useEffect(() => {
    if (status === 'loading') return;
    if (!session) {
      router.push('/');
    }
  }, [session, status, router]);

  // 获取用户统计数据
  useEffect(() => {
    const fetchStats = async () => {
      try {
        setStatsLoading(true);
        setStatsError(false);
        const response = await fetch('/api/user/summary');
        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data.message || '加载账户摘要失败');
        }
        setStats(data.data.stats);
        setRecentOrders(data.data.recentOrders || []);
      } catch (error) {
        console.error('Failed to fetch stats:', error);
        setStatsError(true);
      } finally {
        setStatsLoading(false);
      }
    };

    if (session) {
      fetchStats();
    }
  }, [session]);

  const layout =
    'mx-auto grid max-w-6xl items-start gap-4 px-4 py-5 sm:py-8 md:pr-24 lg:grid-cols-[19rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-5 xl:pr-4';
  if (status === 'loading') {
    return (
      <LoadingRegion className="bg-gray-50">
        <div className={layout}>
          <Skeleton className="h-36" />
          <Skeleton className="h-96 lg:row-span-2" />
          <Skeleton className="h-52" />
        </div>
      </LoadingRegion>
    );
  }
  if (!session) return null;

  const quickLinks = [
    {
      icon: MapPin,
      key: 'addresses',
      title: t('dashboard.quickLinks.addresses.title'),
      description: t('dashboard.quickLinks.addresses.description', {
        count: stats.addressCount,
      }),
    },
    {
      icon: Heart,
      key: 'wishlist',
      title: t('dashboard.quickLinks.wishlist.title'),
      description: t('dashboard.quickLinks.wishlist.description', {
        count: stats.wishlistCount,
      }),
    },
    {
      icon: Settings,
      key: 'settings',
      title: t('dashboard.quickLinks.settings.title'),
      description: t('dashboard.quickLinks.settings.description'),
    },
  ] as const;
  const orderStats = [
    {
      icon: Clock,
      status: 'PENDING',
      label: t('dashboard.orderStats.pending'),
      count: stats.pendingOrders,
      color: 'text-amber-700',
    },
    {
      icon: Truck,
      status: 'SHIPPED',
      label: t('dashboard.orderStats.shipped'),
      count: stats.shippedOrders,
      color: 'text-blue-700',
    },
    {
      icon: CheckCircle,
      status: 'DELIVERED',
      label: t('dashboard.orderStats.completed'),
      count: stats.completedOrders,
      color: 'text-emerald-700',
    },
  ];
  const name = session.user?.name || t('dashboard.defaultUserName');

  return (
    <div className="bg-gray-50">
      <div className={layout}>
        <Card className="flex min-w-0 items-start gap-3 p-4 sm:p-5">
          <Avatar className="size-12">
            <AvatarImage src={session.user?.image || ''} alt="" />
            <AvatarFallback className="bg-emerald-50 text-lg font-semibold text-emerald-900">
              {session.user?.name?.[0] || session.user?.email?.[0] || 'U'}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold [overflow-wrap:anywhere]">
                {name}
              </h1>
              <Badge variant="secondary">{t('dashboard.memberBadge')}</Badge>
            </div>
            <p className="mt-1 text-sm [overflow-wrap:anywhere] text-gray-600">
              {session.user?.email}
            </p>
            <Link
              href="/account/settings"
              className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-sm text-sm font-medium text-emerald-800 hover:underline"
            >
              <Pencil className="size-3.5" />
              {t('dashboard.editProfile')}
            </Link>
          </div>
        </Card>

        <Card className="min-w-0 lg:row-span-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 pt-4 sm:px-6">
            <div className="flex items-baseline gap-2">
              <h2 className="text-lg font-semibold">
                {t('dashboard.ordersTitle')}
              </h2>
              {!statsLoading && !statsError && (
                <span className="text-sm text-gray-600 tabular-nums">
                  ({stats.totalOrders})
                </span>
              )}
            </div>
            <Link
              href="/account/orders"
              className="inline-flex min-h-10 items-center gap-1 rounded-sm text-sm font-medium text-emerald-800 hover:underline"
            >
              {t('dashboard.viewAllOrders')}
              <ChevronRight className="size-4" />
            </Link>
          </div>
          <div
            className="my-4 grid grid-cols-3 divide-x px-2 sm:px-4"
            aria-busy={statsLoading}
          >
            {orderStats.map(({ icon: Icon, status, label, color, count }) => (
              <Link
                key={status}
                href={`/account/orders?status=${status}`}
                className="flex min-w-0 flex-col items-center gap-1 px-1 py-2 text-center transition-colors hover:bg-gray-50"
              >
                <span className="flex items-center gap-2 text-xl font-semibold tabular-nums">
                  <Icon className={`size-5 ${color}`} />
                  {statsLoading ? (
                    <Skeleton className="h-7 w-6" />
                  ) : statsError ? (
                    '—'
                  ) : (
                    count
                  )}
                </span>
                <span className="text-xs text-gray-600 sm:text-sm">
                  {label}
                </span>
              </Link>
            ))}
          </div>
          <div className="border-t px-4 py-4 sm:px-6">
            <h2 className="mb-2 flex items-center gap-2 font-semibold">
              <ShoppingBag className="size-4" />
              {t('dashboard.recentOrders.title')}
            </h2>
            {statsLoading ? (
              <LoadingRegion className="space-y-3">
                {[0, 1, 2].map(i => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </LoadingRegion>
            ) : statsError ? (
              <div className="py-8 text-center text-sm text-gray-600">
                <p>{t('dashboard.loadFailed')}</p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => window.location.reload()}
                >
                  {t('dashboard.retry')}
                </Button>
              </div>
            ) : recentOrders.length === 0 ? (
              <div className="py-6 text-center text-sm text-gray-600">
                <Package className="mx-auto mb-3 size-8 text-gray-400" />
                <p>{t('dashboard.recentOrders.empty')}</p>
                <Button asChild variant="outline" className="mt-4">
                  <Link href="/products">
                    {t('dashboard.recentOrders.cta')}
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="divide-y">
                {recentOrders.map(order => (
                  <Link
                    key={order.id}
                    href={`/account/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm transition-colors hover:bg-gray-50"
                  >
                    <div className="min-w-0 flex-[1_1_8rem]">
                      <p className="font-medium [overflow-wrap:anywhere]">
                        #{order.orderNumber}
                      </p>
                      <p className="mt-1 text-gray-600">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 sm:gap-6">
                      <span className="font-semibold tabular-nums">
                        {order.currency} {Number(order.totalAmount).toFixed(2)}
                      </span>
                      <Badge variant="outline">
                        {tOrders(`status.${order.status.toLowerCase()}`)}
                      </Badge>
                      <ChevronRight className="size-4 text-gray-500" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card className="min-w-0 px-4 sm:px-5">
          <nav aria-label={t('dashboard.pageTitle')} className="divide-y">
            {quickLinks.map(({ key, icon: Icon, title, description }) => (
              <Link
                key={key}
                href={`/account/${key}`}
                className="group flex items-center gap-3 py-3.5 text-sm hover:text-emerald-800"
              >
                <Icon className="size-5 shrink-0 text-gray-600 group-hover:text-emerald-700" />
                <div className="flex-1">
                  <p className="font-medium">{title}</p>
                  {key !== 'settings' && statsLoading ? (
                    <Skeleton className="mt-1 h-4 w-16" />
                  ) : (
                    <p className="mt-0.5 text-xs text-gray-600">
                      {key !== 'settings' && statsError ? '—' : description}
                    </p>
                  )}
                </div>
                <ChevronRight className="size-4 text-gray-500" />
              </Link>
            ))}
          </nav>
        </Card>
      </div>
    </div>
  );
}
