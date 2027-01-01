'use client';
import { useAdminRemoval } from '@/components/admin/removal';
import { usePageRead } from '@/components/admin/page-refresh';

import { AdminReadError } from '@/components/admin/read-error';
import { useNotificationFeed } from '@/hooks/use-notification-feed';
import { useState } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Bell,
  Package,
  ShoppingCart,
  Users,
  AlertCircle,
  CheckCircle,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { AdminNotificationsSkeleton } from '@/components/admin/admin-skeleton';

/**
 * 通知类型
 */
interface Notification {
  id: string;
  type: 'order' | 'product' | 'user' | 'system';
  title: string;
  message: string;
  url?: string;
  read: boolean;
  createdAt: string;
}

/**
 * 通知中心页面
 * 显示所有系统通知,支持筛选、标记已读、删除等操作
 */
export default function NotificationsPage() {
  const router = useRouter();
  const track = usePageRead();
  const { notifications, updateNotifications: setNotifications, loading, failed, retry } =
    useNotificationFeed<Notification>('admin', track);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  // 标记为已读
  const markAsRead = async (notificationId: string) => {
    try {
      const response = await fetch(`/api/admin/notifications/${notificationId}/read`, {
        method: 'POST',
      });

      if (response.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
        );
        toast.success('已标记为已读');
      }
    } catch (error) {
      console.error('标记已读失败:', error);
      toast.error('操作失败');
    }
  };

  // 全部标记为已读
  const markAllAsRead = async () => {
    try {
      const response = await fetch('/api/admin/notifications/read-all', {
        method: 'POST',
      });

      if (response.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        toast.success('已全部标记为已读');
      }
    } catch (error) {
      console.error('标记全部已读失败:', error);
      toast.error('操作失败');
    }
  };

  // 删除通知
  const deleteNotification = async (notificationId: string) => {
    try {
      const response = await fetch(`/api/admin/notifications/${notificationId}`, {
        method: 'DELETE',
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || '删除失败');
      }
      setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      toast.success('已删除通知');
    } catch (error) {
      console.error('删除通知失败:', error);
      toast.error('删除失败');
    }
  };

  // 点击通知
  const handleNotificationClick = (notification: Notification) => {
    markAsRead(notification.id);
    if (notification.url) {
      router.push(notification.url);
    }
  };

  // 获取图标
  const getIcon = (type: string) => {
    switch (type) {
      case 'order':
        return <ShoppingCart className="h-5 w-5 text-green-500" />;
      case 'product':
        return <Package className="h-5 w-5 text-blue-500" />;
      case 'user':
        return <Users className="h-5 w-5 text-purple-500" />;
      case 'system':
        return <AlertCircle className="h-5 w-5 text-orange-500" />;
      default:
        return <Bell className="h-5 w-5 text-gray-500" />;
    }
  };

  // 获取类型标签
  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'order':
        return '订单';
      case 'product':
        return '商品';
      case 'user':
        return '用户';
      case 'system':
        return '系统';
      default:
        return '';
    }
  };

  // 格式化时间
  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // 筛选通知
  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    return true;
  });

  const removal = useAdminRemoval(filteredNotifications.map(n => n.id), {
    name: '通知',
    scope: filter,
    endpoint: '/api/admin/notifications/',
    onRemoved: ids => setNotifications(rows => rows.filter(row => !ids.includes(row.id))),
  });

  // 未读数量
  const unreadCount = notifications.filter((n) => !n.read).length;

  if (loading && !notifications.length) {
    return (
      <>
        <AdminNotificationsSkeleton />
      </>
    );
  }

  return (
    <Tabs
      value={filter}
      onValueChange={value => setFilter(value === 'unread' ? 'unread' : 'all')}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">通知中心</h1>
          {!failed && <p className="text-gray-600 mt-1">
            共 {notifications.length} 条通知，{unreadCount} 条未读
          </p>}
        </div>
        {unreadCount > 0 && (
          <Button onClick={markAllAsRead}>全部标记为已读</Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            通知列表
          </CardTitle>
          <CardDescription>点击通知查看详情</CardDescription>
        </CardHeader>
        <CardContent>
          <TabsList aria-label="通知列表">
            <TabsTrigger value="all">全部</TabsTrigger>
            <TabsTrigger value="unread">未读</TabsTrigger>
          </TabsList>
          <TabsContent value={filter} className="mt-4">
            {failed && <AdminReadError title={['通知加载失败', 'Could not load notifications']} retry={loading ? undefined : retry} />}
            {filteredNotifications.length > 0 ? (
              <div className="space-y-3">
                {removal.bar}
                {filteredNotifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`p-4 rounded-lg border transition-colors ${
                      !notification.read
                        ? 'bg-blue-50 border-blue-200'
                        : 'bg-white border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-4">
                      {/* 图标 */}
                      <div className="mt-1 flex items-center gap-2">
                        {removal.box(notification.id, notification.title)}
                        {getIcon(notification.type)}
                      </div>

                      {/* 内容 */}
                      <div
                        className="cursor-pointer wrap-anywhere"
                        onClick={() => handleNotificationClick(notification)}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-medium text-gray-900">
                              {notification.title}
                            </h3>
                            <Badge variant="secondary" className="text-xs">
                              {getTypeLabel(notification.type)}
                            </Badge>
                            {!notification.read && (
                              <div className="h-2 w-2 rounded-full bg-blue-500" />
                            )}
                          </div>
                          <span className="text-xs text-gray-500 whitespace-nowrap">
                            {formatTime(notification.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 mt-1">{notification.message}</p>
                      </div>

                      {/* 操作按钮 */}
                      <div className="col-span-2 flex items-center justify-end gap-1 sm:col-span-1">
                        {!notification.read && (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label="标记为已读"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAsRead(notification.id);
                            }}
                          >
                            <CheckCircle className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="删除通知"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNotification(notification.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : !failed && (
              <div className="py-12 text-center">
                <CheckCircle className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">
                  {filter === 'unread' ? '没有未读通知' : '暂无通知'}
                </p>
              </div>
            )}
          </TabsContent>
        </CardContent>
      </Card>
    </Tabs>
  );
}
