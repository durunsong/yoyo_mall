/**
 * 订单管理页面
 * 实现订单的查看、搜索、筛选和状态更新功能
 * 包括:订单列表、订单详情、状态更新、物流信息
 */

'use client';

import { AdminEmptyState } from '@/components/admin/empty-state';
import { formatCurrency } from '@/lib/currency';

import { useEffect, useState } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ListSearch } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Eye,
  Package,
  Truck,
  CheckCircle,
  XCircle,
  Clock,
  DollarSign,
  FileText,
  SearchX,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDate } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActions } from '@/components/admin/bulk-actions';
import { ExportButton } from '@/components/admin/export-button';
import { orderFilters } from '@/lib/admin-navigation';
import { useRouter, useSearchParams } from 'next/navigation';
import { OrdersPageSkeleton } from '@/components/admin/admin-skeleton';

// 订单接口定义
interface Order {
  payments: { status: string }[];
  id: string;
  orderNumber: string;
  userId: string;
  status: 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';
  currency: string;
  subtotal: number;
  taxAmount: number;
  shippingAmount: number;
  discountAmount: number;
  totalAmount: number;
  createdAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
  };
  items?: Array<{
    id: string;
    productSnapshot: any;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  shippingAddress?: {
    firstName: string;
    lastName: string;
    addressLine1: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
    phone?: string;
  };
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const params = useSearchParams();
  const statusFilter = orderFilters.find(s => s === params?.get('status')) ?? 'all';
  const [failed, setFailed] = useState(false);
  const [pages, setPages] = useState(1);
  const requestedPage = Number(params?.get('page'));
  // Keep the pagination offset within a signed 32-bit integer.
  const pageSize = 100;
  const page = Number.isInteger(requestedPage) && requestedPage > 0 &&
    requestedPage <= Math.floor(0x7fffffff / pageSize) ? requestedPage : 1;
  function navigate(status: string, next = 1) {
    const query = new URLSearchParams(params?.toString());
    if (status === 'all') query.delete('status');
    else query.set('status', status);
    if (next === 1) query.delete('page');
    else query.set('page', String(next));
    router.push(`/admin/orders?${query}`);
  }
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
  const [isDetailDialogOpen, setIsDetailDialogOpen] = useState(false);
  const [statusCounts, setStatusCounts] = useState({
    all: 0,
    PENDING: 0,
    CONFIRMED: 0,
    PROCESSING: 0,
    SHIPPED: 0,
    DELIVERED: 0,
  });

  // 获取订单列表
  const fetchOrders = async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      setFailed(false);
      const params = new URLSearchParams({ limit: String(pageSize), page: String(page) });
      if (statusFilter !== 'all') {
        params.set('status', statusFilter);
      }
      const response = await fetch(`/api/admin/orders?${params.toString()}`, { signal });
      const data = await response.json();
      if (signal?.aborted) return;
      if (data.success) {
        setSelectedOrders([]);
        setPages(data.pagination.totalPages);
        setOrders(data.data);
        setStatusCounts({
          all: data.counts?.total ?? data.data.length,
          PENDING: data.counts?.PENDING ?? 0,
          CONFIRMED: data.counts?.CONFIRMED ?? 0,
          PROCESSING: data.counts?.PROCESSING ?? 0,
          SHIPPED: data.counts?.SHIPPED ?? 0,
          DELIVERED: data.counts?.DELIVERED ?? 0,
        });
      } else {
        setFailed(true);
      }
    } catch (error) {
      if (signal?.aborted) return;
      setFailed(true);
      console.error('Failed to fetch orders:', error);
      toast.error('加载订单列表失败');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const request = new AbortController();
    fetchOrders(request.signal);
    return () => request.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, page]);

  // 筛选订单
  const filteredOrders = orders.filter((order) => {
    const matchesSearch =
      order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.user?.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.user?.name?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  // 查看订单详情
  const handleViewOrder = (order: Order) => {
    setSelectedOrder(order);
    setIsDetailDialogOpen(true);
  };

  // 切换订单选择
  const toggleOrderSelection = (orderId: string) => {
    setSelectedOrders((prev) =>
      prev.includes(orderId)
        ? prev.filter((id) => id !== orderId)
        : [...prev, orderId],
    );
  };

  // 全选/取消全选
  const toggleSelectAll = () => {
    if (selectedOrders.length === filteredOrders.length) {
      setSelectedOrders([]);
    } else {
      setSelectedOrders(filteredOrders.map((o) => o.id));
    }
  };

  // 批量操作处理
  const handleBulkAction = async (action: string) => {
    if (selectedOrders.length === 0) {
      toast.error('请先选择订单');
      return;
    }

    try {
      if (action !== 'cancel' || !confirm('逐单核对支付并取消选中的待付款订单？')) return;
      let successCount = 0;
      for (const orderId of selectedOrders) {
        const response = await fetch(`/api/admin/orders/${orderId}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'CANCELLED' }),
        });
        if (response.ok) successCount++;
      }
      toast.info(`已取消 ${successCount}，待核对 ${selectedOrders.length - successCount}`);
      setSelectedOrders([]);
      fetchOrders();
    } catch (error) {
      console.error('Bulk action failed:', error);
      toast.error('批量操作失败');
    }
  };

  // 状态Badge颜色和图标
  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'PENDING':
        return { variant: 'secondary' as const, icon: Clock, text: '待处理' };
      case 'CONFIRMED':
        return { variant: 'default' as const, icon: CheckCircle, text: '已确认' };
      case 'PROCESSING':
        return { variant: 'default' as const, icon: Package, text: '处理中' };
      case 'SHIPPED':
        return { variant: 'default' as const, icon: Truck, text: '已发货' };
      case 'DELIVERED':
        return { variant: 'default' as const, icon: CheckCircle, text: '已送达' };
      case 'CANCELLED':
        return { variant: 'destructive' as const, icon: XCircle, text: '已取消' };
      case 'REFUNDED':
        return { variant: 'outline' as const, icon: DollarSign, text: '已退款' };
      default:
        return { variant: 'secondary' as const, icon: Clock, text: status };
    }
  };

  // 订单统计
  const stats = {
    total: statusCounts.all,
    pending: statusCounts.PENDING,
    processing:
      statusCounts.CONFIRMED + statusCounts.PROCESSING + statusCounts.SHIPPED,
    completed: statusCounts.DELIVERED,
  };

  if (failed) return <p role="alert">加载订单列表失败，<button className="underline" onClick={() => fetchOrders()}>重试</button></p>;
  if (loading) {
    return (
      <>
        <OrdersPageSkeleton />
      </>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {/* 页头 */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">订单管理</h1>
          <p className="mt-1 text-gray-600">处理和跟踪所有订单,更新订单状态</p>
        </div>

        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">总订单数</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">待处理</CardTitle>
              <Clock className="h-4 w-4 text-orange-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.pending}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">处理中</CardTitle>
              <Package className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.processing}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">已完成</CardTitle>
              <CheckCircle className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.completed}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">原币实收与退款</CardTitle>
              <DollarSign className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                <button className="text-sm underline" onClick={() => router.push('/admin/analytics')}>查看分币种明细</button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 筛选和搜索 */}
        <Card>
          <CardHeader>
            <CardTitle>订单列表</CardTitle>
            <CardDescription>查看和管理所有订单</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              {/* 搜索框 */}
              <ListSearch
                placeholder="搜索订单号、客户姓名或邮箱..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />

              {/* 状态筛选 */}
              <Select value={statusFilter} onValueChange={navigate}>
                <SelectTrigger aria-label="订单状态" className="max-w-[180px] flex-[1_1_7rem]">
                  <SelectValue placeholder="选择状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">所有状态</SelectItem>
                  <SelectItem value="ACTIVE">已确认至已发货</SelectItem>
                  <SelectItem value="PENDING">待处理</SelectItem>
                  <SelectItem value="CONFIRMED">已确认</SelectItem>
                  <SelectItem value="PROCESSING">处理中</SelectItem>
                  <SelectItem value="SHIPPED">已发货</SelectItem>
                  <SelectItem value="DELIVERED">已送达</SelectItem>
                  <SelectItem value="CANCELLED">已取消</SelectItem>
                  <SelectItem value="REFUNDED">已退款</SelectItem>
                </SelectContent>
              </Select>

              {filteredOrders.length > 0 && (
                <ExportButton
                  data={filteredOrders}
                  filename="orders"
                  fields={[
                    { key: 'orderNumber', label: '订单号' },
                    { key: 'user.name', label: '客户姓名' },
                    { key: 'user.email', label: '客户邮箱' },
                    { key: 'totalAmount', label: '订单金额' },
                    { key: 'status', label: '订单状态' },
                    { key: 'createdAt', label: '下单时间' },
                  ]}
                />
              )}
            </div>

            {selectedOrders.length > 0 && (
              <div className="mb-4">
                <BulkActions
                  selectedIds={selectedOrders}
                  actions={[
                    { label: '批量取消', value: 'cancel', icon: XCircle, variant: 'destructive' },
                  ]}
                  onAction={handleBulkAction}
                />
              </div>
            )}

            {/* 订单表格 */}
            {filteredOrders.length === 0 ? (
              searchTerm || statusFilter !== 'all' || page > 1 ? (
                <AdminEmptyState
                  icon={SearchX}
                  title={
                    searchTerm
                      ? '本页没有匹配的订单'
                      : page > 1
                        ? '本页没有订单'
                        : '该状态下没有订单'
                  }
                  description={
                    searchTerm
                      ? '搜索仅匹配当前页的订单号、客户姓名或邮箱。'
                      : '返回订单首页查看所有状态的订单。'
                  }
                  action={{
                    label:
                      !searchTerm && statusFilter === 'all' ? '返回第一页' : '清空筛选',
                    onClick: () => {
                      setSearchTerm('');
                      if (statusFilter !== 'all' || page > 1) navigate('all');
                    },
                  }}
                />
              ) : (
                <AdminEmptyState
                  icon={FileText}
                  title="暂无订单"
                  description="顾客下单后，可在这里核对订单并安排发货。"
                />
              )
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          checked={selectedOrders.length === filteredOrders.length}
                          onCheckedChange={toggleSelectAll}
                        />
                      </TableHead>
                      <TableHead>订单号</TableHead>
                      <TableHead>客户</TableHead>
                      <TableHead>金额</TableHead>
                      <TableHead>状态</TableHead>
                      <TableHead>下单时间</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => {
                      const statusConfig = getStatusConfig(order.status);
                      const StatusIcon = statusConfig.icon;
                      return (
                        <TableRow key={order.id}>
                          <TableCell>
                            <Checkbox
                              checked={selectedOrders.includes(order.id)}
                              onCheckedChange={() => toggleOrderSelection(order.id)}
                            />
                          </TableCell>
                          <TableCell className="font-mono text-sm">
                            {order.orderNumber}
                          </TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">
                                {order.user?.name || '未知用户'}
                              </div>
                              <div className="text-sm text-gray-500">
                                {order.user?.email || '-'}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {formatCurrency(order.totalAmount, order.currency)}
                            </div>
                            {order.discountAmount > 0 && (
                              <div className="text-sm text-gray-500">
                                优惠 -{formatCurrency(order.discountAmount, order.currency)}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusConfig.variant}>
                              <StatusIcon className="mr-1 h-3 w-3" />
                              {statusConfig.text}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-gray-600">
                            {formatDate(new Date(order.createdAt))}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => router.push(`/admin/orders/${order.id}`)}
                              >
                                <Eye className="mr-1 h-4 w-4" />
                                详情
                              </Button>
                              {order.payments.some(row => row.status === 'COMPLETED') && ['CONFIRMED','PROCESSING','SHIPPED'].includes(order.status) && (
                                <Button variant="outline" size="sm" onClick={() => router.push(`/admin/orders/${order.id}#fulfillment`)}>
                                  {order.status === 'CONFIRMED' ? '开始备货' : order.status === 'PROCESSING' ? '登记发货' : '查看物流'}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
            {(pages > 1 || page > 1) && <div className="flex items-center justify-end gap-3 pt-3">
              <Button disabled={page <= 1} onClick={() => navigate(statusFilter,page-1)}>上一页</Button>
              {page} / {pages}
              <Button disabled={page >= pages} onClick={() => navigate(statusFilter,page+1)}>下一页</Button>
            </div>}
          </CardContent>
        </Card>
      </div>

      {/* 订单详情对话框 */}
      <Dialog open={isDetailDialogOpen} onOpenChange={setIsDetailDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>订单详情</DialogTitle>
            <DialogDescription>
              订单号: {selectedOrder?.orderNumber}
            </DialogDescription>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4">
              {/* 订单状态 */}
              <div className="flex items-center justify-between rounded-lg bg-gray-50 p-4">
                <div>
                  <p className="text-sm text-gray-600">订单状态</p>
                  <Badge variant={getStatusConfig(selectedOrder.status).variant} className="mt-1">
                    {getStatusConfig(selectedOrder.status).text}
                  </Badge>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-600">下单时间</p>
                  <p className="font-medium">
                    {formatDate(new Date(selectedOrder.createdAt))}
                  </p>
                </div>
              </div>

              {/* 客户信息 */}
              <div>
                <h4 className="mb-2 font-semibold">客户信息</h4>
                <div className="space-y-1 rounded-lg border p-3">
                  <p className="text-sm">
                    <span className="text-gray-600">姓名:</span>{' '}
                    {selectedOrder.user?.name || '未知'}
                  </p>
                  <p className="text-sm">
                    <span className="text-gray-600">邮箱:</span>{' '}
                    {selectedOrder.user?.email || '-'}
                  </p>
                </div>
              </div>

              {/* 配送地址 */}
              {selectedOrder.shippingAddress && (
                <div>
                  <h4 className="mb-2 font-semibold">配送地址</h4>
                  <div className="space-y-1 rounded-lg border p-3">
                    <p className="text-sm">
                      {selectedOrder.shippingAddress.firstName}{' '}
                      {selectedOrder.shippingAddress.lastName}
                    </p>
                    <p className="text-sm">{selectedOrder.shippingAddress.addressLine1}</p>
                    <p className="text-sm">
                      {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.state}{' '}
                      {selectedOrder.shippingAddress.postalCode}
                    </p>
                    <p className="text-sm">{selectedOrder.shippingAddress.country}</p>
                    {selectedOrder.shippingAddress.phone && (
                      <p className="text-sm">电话: {selectedOrder.shippingAddress.phone}</p>
                    )}
                  </div>
                </div>
              )}

              {/* 订单商品 */}
              <div>
                <h4 className="mb-2 font-semibold">订单商品</h4>
                <div className="space-y-2">
                  {!selectedOrder.items?.length && (
                    <AdminEmptyState
                      compact
                      title="暂无商品明细"
                      description="请打开订单详情核对商品信息。"
                    />
                  )}
                  {selectedOrder.items?.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div className="flex-1">
                        <p className="font-medium">
                          {item.productSnapshot?.name || '商品'}
                        </p>
                        <p className="text-sm text-gray-600">
                          数量: {item.quantity} × {formatCurrency(item.unitPrice, selectedOrder.currency)}
                        </p>
                      </div>
                      <div className="font-medium">{formatCurrency(item.totalPrice, selectedOrder.currency)}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 订单金额 */}
              <div className="space-y-2 rounded-lg bg-gray-50 p-4">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">小计</span>
                  <span>{formatCurrency(selectedOrder.subtotal, selectedOrder.currency)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">运费</span>
                  <span>{formatCurrency(selectedOrder.shippingAmount, selectedOrder.currency)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">税费</span>
                  <span>{formatCurrency(selectedOrder.taxAmount, selectedOrder.currency)}</span>
                </div>
                {selectedOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-sm text-green-600">
                    <span>优惠</span>
                    <span>-{formatCurrency(selectedOrder.discountAmount, selectedOrder.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-2 font-semibold">
                  <span>总计</span>
                  <span>{formatCurrency(selectedOrder.totalAmount, selectedOrder.currency)}</span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDetailDialogOpen(false)}>
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </>
  );
}
