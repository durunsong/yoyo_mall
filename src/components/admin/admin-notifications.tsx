'use client';

import { AdminEmptyState } from '@/components/admin/empty-state';
import { useNotificationFeed } from '@/hooks/use-notification-feed';
import { Bell, Package, ShoppingCart, Users, AlertCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CountBadge } from '@/components/ui/count-badge';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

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
 * 后台通知中心组件
 * 功能:
 * - 显示系统通知
 * - 新订单提醒
 * - 库存预警
 * - 用户反馈
 * - 标记已读/未读
 * - 跳转到相关页面
 */
export function AdminNotifications() {
  const router = useRouter();
  const { notifications, loading, failed, updateNotifications, open, onOpenChange } = useNotificationFeed<Notification>('admin');

  // 标记为已读
  const markAsRead = async (notificationId: string) => {
    try {
      const response = await fetch(`/api/admin/notifications/${notificationId}/read`, {
        method: 'POST',
      });

      if (response.ok) {
        updateNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
        );
      }
    } catch (error) {
      console.error('标记已读失败:', error);
    }
  };

  // 全部标记为已读
  const markAllAsRead = async () => {
    try {
      const response = await fetch('/api/admin/notifications/read-all', {
        method: 'POST',
      });

      if (response.ok) {
        updateNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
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

      if (response.ok) {
        updateNotifications((prev) => prev.filter((n) => n.id !== notificationId));
        toast.success('已删除通知');
      }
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
      onOpenChange(false);
    }
  };

  // 获取图标
  const getIcon = (type: string) => {
    switch (type) {
      case 'order':
        return <ShoppingCart className="h-4 w-4 text-green-500" />;
      case 'product':
        return <Package className="h-4 w-4 text-blue-500" />;
      case 'user':
        return <Users className="h-4 w-4 text-purple-500" />;
      case 'system':
        return <AlertCircle className="h-4 w-4 text-orange-500" />;
      default:
        return <Bell className="h-4 w-4 text-muted-foreground" />;
    }
  };

  // 格式化时间
  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return '刚刚';
    if (minutes < 60) return `${minutes}分钟前`;
    if (hours < 24) return `${hours}小时前`;
    if (days < 7) return `${days}天前`;
    return date.toLocaleDateString('zh-CN');
  };

  // 未读数量
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="通知中心" aria-describedby={unreadCount ? 'admin-notifications-count' : undefined} className="relative h-10 w-10">
          <CountBadge id="admin-notifications-count" count={unreadCount}>
            <Bell className="size-4" />
          </CountBadge>
        </Button>
      </PopoverTrigger>

      <PopoverContent aria-label="通知中心" align="end" sideOffset={6} className="w-96 max-w-[calc(100vw-1rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-0">
        {/* 头部 */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-semibold text-sm">通知中心</h3>
            {unreadCount > 0 && (
              <Badge variant="secondary" className="text-xs">
                {unreadCount} 条未读
              </Badge>
            )}
          </div>
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllAsRead} className="h-7 text-xs">
              全部已读
            </Button>
          )}
        </div>

        {/* 通知列表 */}
        <div className="max-h-96 overflow-y-auto">
          {notifications.length > 0 && failed && !loading && (
            <AdminEmptyState
              compact
              error
              title="通知刷新失败"
              description="下方仍是上次获取的通知。"
              action={{ label: '重试', onClick: () => onOpenChange(true) }}
            />
          )}
          {notifications.length > 0 ? (
            <div className="divide-y">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`relative px-4 py-3 hover:bg-muted/60 transition-colors ${
                    !notification.read ? 'bg-emerald-500/5' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* 图标 */}
                    <div className="mt-0.5">{getIcon(notification.type)}</div>

                    {/* 内容 */}
                    <div
                      className="min-w-0 flex-1 [overflow-wrap:anywhere]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => handleNotificationClick(notification)} className="text-left text-sm font-medium text-foreground after:absolute after:inset-0">
                          {notification.title}
                        </button>
                        {!notification.read && (
                          <div className="h-2 w-2 rounded-full bg-blue-500 mt-1.5 flex-shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{notification.message}</p>
                      <p className="text-xs text-muted-foreground mt-1">{formatTime(notification.createdAt)}</p>
                    </div>

                    {/* 删除按钮 */}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`删除通知：${notification.title}`}
                      className="relative h-7 w-7 flex-shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNotification(notification.id);
                      }}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : loading ? (
            <p role="status" className="text-muted-foreground p-5 text-center text-sm">正在获取通知…</p>
          ) : failed ? (
            <AdminEmptyState
              compact
              error
              title="通知加载失败"
              description="请重新获取通知列表。"
              action={{ label: '重试', onClick: () => onOpenChange(true) }}
            />
          ) : (
            <AdminEmptyState
              compact
              title="暂无通知"
              description="收到新消息后会在这里提醒你。"
            />
          )}
        </div>

        {/* 底部 */}
        {notifications.length > 0 && (
          <div className="px-4 py-3 border-t bg-muted/60">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs"
              onClick={() => {
                router.push('/admin/notifications');
                onOpenChange(false);
              }}
            >
              查看全部通知
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

