/**
 * 数据分析页面
 * 展示销售趋势、用户增长、热门商品等统计数据
 * 使用 ECharts 进行数据可视化
 */

'use client';

import { AdminEmptyState } from '@/components/admin/empty-state';
import { useEffect, useState } from 'react';
import { SearchSummary, type SearchReport } from './search-summary';
import { CommercePanel } from '@/components/admin/commerce-panel';
import type { CommerceReport } from '@/lib/server/commerce-report';
import { formatCurrency } from '@/lib/currency';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ShoppingCart,
  Users,
  Package,
  TrendingUp,
  TrendingDown,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { LineChart, BarChart, PieChart } from '@/components/admin/charts';
import { AnalyticsSkeleton } from '@/components/admin/admin-skeleton';

// 数据类型定义
interface AnalyticsData {
  commerce: CommerceReport;
  search: SearchReport;
  overview: {
    totalOrders: number;
    totalRevenue: number;
    totalUsers: number;
    totalProducts: number;
    pendingOrders: number;
    processingOrders: number;
    completedOrders: number;
    ordersGrowth: number;
    usersGrowth: number;
    revenueGrowth: number;
  };
  charts: {
    orders: Array<{
      date: string;
      count: number;
      revenue: number;
    }>;
    users: Array<{
      date: string;
      count: number;
    }>;
  };
  topProducts: Array<{
    id: string;
    name: string;
    price: number;
    image: string | null;
    orderCount: number;
    totalQuantity: number;
  }>;
  latestOrders: Array<{
    id: string;
    orderNumber: string;
    currency: string;
    status: string;
    totalAmount: number;
    createdAt: string;
    user: {
      name: string;
      email: string;
    };
  }>;
}

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('30'); // 默认30天
  const [data, setData] = useState<AnalyticsData | null>(null);

  // 加载数据
  const fetchAnalytics = async (signal: AbortSignal) => {
    try {
      setData(null);
      setLoading(true);
      const response = await fetch(`/api/admin/analytics?period=${period}`, { signal });
      const result = await response.json();

      if (signal.aborted) return;
      if (result.success) {
        setData(result.data);
      } else {
        toast.error(result.error || '加载数据失败');
      }
    } catch (error) {
      if (signal.aborted) return;
      console.error('Failed to fetch analytics:', error);
      toast.error('加载数据失败');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchAnalytics(controller.signal);
    return () => controller.abort();
  }, [period]);

  // 格式化日期
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
    });
  };

  // 订单状态徽章
  const getStatusBadge = (status: string) => {
    const statusMap: { [key: string]: { label: string; variant: any } } = {
      PENDING: { label: '待处理', variant: 'secondary' },
      CONFIRMED: { label: '已确认', variant: 'default' },
      PROCESSING: { label: '处理中', variant: 'default' },
      SHIPPED: { label: '已发货', variant: 'default' },
      DELIVERED: { label: '已完成', variant: 'default' },
      CANCELLED: { label: '已取消', variant: 'destructive' },
      REFUNDED: { label: '已退款', variant: 'destructive' },
    };
    const info = statusMap[status] || { label: status, variant: 'secondary' };
    return <Badge variant={info.variant}>{info.label}</Badge>;
  };

  // 渲染增长指标
  const renderGrowth = (growth: number) => {
    const isPositive = growth >= 0;
    const Icon = isPositive ? ArrowUpRight : ArrowDownRight;
    const color = isPositive ? 'text-green-600' : 'text-red-600';

    return (
      <div className={`flex items-center gap-1 text-sm ${color}`}>
        <Icon className="h-4 w-4" />
        <span>{Math.abs(growth).toFixed(1)}%</span>
      </div>
    );
  };

  if (!loading && !data) return <><div role="alert">统计加载失败，<button className="underline" onClick={() => window.location.reload()}>重新加载</button></div></>;
  if (loading || !data) {
    return (
      <>
        <AnalyticsSkeleton />
      </>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {/* 页面标题 */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">数据分析</h1>
            <p className="mt-1 text-muted-foreground">查看销售数据和分析报表</p>
          </div>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger aria-label="统计周期" className="w-full sm:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">最近 7 天</SelectItem>
              <SelectItem value="30">最近 30 天</SelectItem>
              <SelectItem value="90">最近 90 天</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <CommercePanel report={data.commerce} />
        <SearchSummary key={period} report={data.search} />
        {/* 核心指标卡片 */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">总订单</CardTitle>
              <ShoppingCart className="h-4 w-4 text-gray-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{data.overview.totalOrders}</div>
              {renderGrowth(data.overview.ordersGrowth)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">总用户</CardTitle>
              <Users className="h-4 w-4 text-gray-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{data.overview.totalUsers}</div>
              {renderGrowth(data.overview.usersGrowth)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">总商品</CardTitle>
              <Package className="h-4 w-4 text-gray-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{data.overview.totalProducts}</div>
              <p className="text-sm text-gray-500 mt-1">库存总数</p>
            </CardContent>
          </Card>
        </div>

        {/* 订单状态统计 */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">待处理订单</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-yellow-600">
                {data.overview.pendingOrders}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">处理中订单</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">
                {data.overview.processingOrders}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">已完成订单</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {data.overview.completedOrders}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 销售趋势图表 - 使用 ECharts 折线图 */}
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>订单趋势</CardTitle>
              <CardDescription>最近{period}天的订单数量变化</CardDescription>
            </CardHeader>
            <CardContent>
              {data.charts.orders.some(item => item.count > 0) ? (
                <LineChart
                  data={{
                    xAxis: data.charts.orders.map(item => formatDate(item.date)),
                    series: [
                      {
                        name: '订单数量',
                        data: data.charts.orders.map(item => item.count),
                        color: '#3b82f6',
                      },
                    ],
                  }}
                  height={300}
                />
              ) : (
                <AdminEmptyState
                  title="这段时间暂无订单"
                  description="有新订单后，这里会按天展示订单数量。"
                />
              )}
            </CardContent>
          </Card>
        </div>

        {/* 订单状态分布 - 使用 ECharts 饼图 */}
        <Card>
          <CardHeader>
            <CardTitle>订单状态分布</CardTitle>
            <CardDescription>当前各状态订单的占比情况</CardDescription>
          </CardHeader>
          <CardContent>
            {data.overview.pendingOrders || data.overview.processingOrders || data.overview.completedOrders ? (
              <PieChart
                data={[
                  { name: '待处理', value: data.overview.pendingOrders },
                  { name: '处理中', value: data.overview.processingOrders },
                  { name: '已完成', value: data.overview.completedOrders },
                ]}
                height={350}
              />
            ) : (
              <AdminEmptyState
                title="暂无可展示的订单分布"
                description="这里只统计待处理、处理中和已完成的订单。"
              />
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6">
          {/* 最近订单 */}
          <Card>
            <CardHeader>
              <CardTitle>最近订单</CardTitle>
              <CardDescription>最新的订单记录</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {!data.latestOrders.length && (
                  <AdminEmptyState
                    compact
                    title="暂无最近订单"
                    description="顾客下单后，可在这里查看最新订单和处理状态。"
                  />
                )}
                {data.latestOrders.slice(0, 5).map((order) => (
                  <div key={order.id} className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{order.orderNumber}</p>
                      <p className="text-sm text-gray-500 truncate">
                        {order.user.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="font-medium">{formatCurrency(Number(order.totalAmount), order.currency)}</p>
                        <p className="text-xs text-gray-500">
                          {formatDate(order.createdAt)}
                        </p>
                      </div>
                      {getStatusBadge(order.status)}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 用户增长趋势 - 使用 ECharts 柱状图 */}
        <Card>
          <CardHeader>
            <CardTitle>用户增长趋势</CardTitle>
            <CardDescription>最近{period}天的新注册用户数量</CardDescription>
          </CardHeader>
          <CardContent>
            {data.charts.users.some(item => item.count > 0) ? (
              <BarChart
                data={{
                  xAxis: data.charts.users.map(item => formatDate(item.date)),
                  series: [
                    {
                      name: '新增用户',
                      data: data.charts.users.map(item => item.count),
                      color: '#8b5cf6',
                    },
                  ],
                }}
                height={300}
              />
            ) : (
              <AdminEmptyState
                title="这段时间暂无新用户"
                description="可切换统计周期查看其他时段的注册情况。"
              />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
