/**
 * 用户通知组件
 * 前台用户的通知中心，显示订单、系统等通知
 */

'use client';

import { useNotificationFeed } from '@/hooks/use-notification-feed';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Bell, Package, Heart, Gift, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CountBadge } from '@/components/ui/count-badge';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

// 通知类型
type NotificationType = 'order' | 'system' | 'promotion' | 'wishlist';

// 通知接口
interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  link?: string;
  createdAt: string;
}

// 通知图标映射
const notificationIcons: Record<NotificationType, LucideIcon> = {
  order: Package,
  system: Bell,
  promotion: Gift,
  wishlist: Heart,
};

// 通知颜色映射
const notificationColors: Record<NotificationType, string> = {
  order: 'text-blue-600',
  system: 'text-muted-foreground',
  promotion: 'text-pink-600',
  wishlist: 'text-red-600',
};

export function UserNotifications() {
  const { data: session } = useSession();
  return session?.user?.id ? <NotificationMenu key={session.user.id} /> : null;
}

function NotificationMenu() {
  const { t, locale } = useStaticTranslations('navigation');
  const { t: common } = useStaticTranslations('common');
  const router = useRouter();
  const { notifications, updateNotifications, unreadCount, setUnreadCount, loading, open, onOpenChange } = useNotificationFeed<Notification>('user');

  // 标记为已读
  const markAsRead = async (id: string) => {
    try {
      const response = await fetch(`/api/user/notifications/${id}/read`, {
        method: 'POST',
      });
      const data = await response.json();

      if (data.success) {
        updateNotifications(prev =>
          prev.map(n => (n.id === id ? { ...n, read: true } : n)),
        );
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    } catch (error) {
      console.error('标记已读失败:', error);
    }
  };

  // 标记所有为已读
  const markAllAsRead = async () => {
    try {
      const response = await fetch('/api/user/notifications/read-all', {
        method: 'POST',
      });
      const data = await response.json();

      if (data.success) {
        updateNotifications(prev => prev.map(n => ({ ...n, read: true })));
        setUnreadCount(0);
      }
    } catch (error) {
      console.error('标记已读失败:', error);
    }
  };

  // 清除通知
  const removeNotification = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const response = await fetch(`/api/user/notifications/${id}`, {
        method: 'DELETE',
      });
      const data = await response.json();

      if (data.success) {
        const deletedNotification = notifications.find(n => n.id === id);
        updateNotifications(prev => prev.filter(n => n.id !== id));
        // 如果删除的是未读通知，更新未读数量
        if (deletedNotification && !deletedNotification.read) {
          setUnreadCount(prev => Math.max(0, prev - 1));
        }
      }
    } catch (error) {
      console.error('删除通知失败:', error);
    }
  };

  // 点击通知
  const handleNotificationClick = async (notification: Notification) => {
    // 如果未读，先标记为已读
    if (!notification.read) {
      await markAsRead(notification.id);
    }
    if (notification.link) {
      router.push(notification.link);
      onOpenChange(false);
    }
  };

  // 格式化时间
  const formatTime = (date: Date | string) => {
    const now = new Date();
    // 确保date是Date对象
    const dateObj = date instanceof Date ? date : new Date(date);
    const diff = now.getTime() - dateObj.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    const relative = new Intl.RelativeTimeFormat(locale);
    if (minutes < 60) return relative.format(-minutes, 'minute');
    if (hours < 24) return relative.format(-hours, 'hour');
    if (days < 7) return relative.format(-days, 'day');
    return dateObj.toLocaleDateString(locale);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-10 w-10"
          aria-describedby={unreadCount ? 'header-notifications-count' : undefined}
          aria-label={t('notifications')}
        >
          <CountBadge id="header-notifications-count" count={unreadCount}>
            <Bell className="size-4" />
          </CountBadge>
        </Button>
      </PopoverTrigger>

      <PopoverContent aria-label={t('notifications')} align="end" className="w-96 max-w-[calc(100vw-1rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-0">
        {/* 头部 */}
        <div className="flex items-center justify-between px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-semibold text-sm">{t('notifications')}</h3>
            {unreadCount > 0 && (
              <Badge variant="secondary" className="text-xs">
                {t('unread', { count: unreadCount })}
              </Badge>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={markAllAsRead}
              className="h-7 text-xs hover:bg-muted"
            >
              {t('markAll')}
            </Button>
          )}
        </div>

        {/* 通知列表 */}
        <div className="max-h-96 overflow-y-auto">
          {loading ? (
            <div className="py-12 text-center">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-foreground" aria-label={t('loading')} />
              <p className="text-sm text-muted-foreground mt-2">{t('loading')}</p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-12 text-center">
              <Bell className="h-12 w-12 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">{t('emptyNotifications')}</p>
            </div>
          ) : (
            notifications.map(notification => {
              const Icon = notificationIcons[notification.type] ?? Bell;
              const colorClass = notificationColors[notification.type];

              return (
                <div
                  key={notification.id}
                  className={cn(
                    'px-4 py-3 cursor-pointer transition-all hover:bg-muted/60 relative group shadow-sm',
                    !notification.read && 'bg-emerald-500/5',
                  )}
                >
                  {/* 未读标记 */}
                  {!notification.read && (
                    <div className="absolute left-2 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-blue-600" />
                  )}

                  <div className="flex items-start gap-3 pl-3">
                    {/* 图标 */}
                    <div className={cn('flex-shrink-0 mt-0.5', colorClass)}>
                      <Icon className="h-4 w-4" />
                    </div>

                    {/* 内容 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => handleNotificationClick(notification)} className={cn(
                          'text-left text-sm font-medium [overflow-wrap:anywhere] after:absolute after:inset-0',
                          !notification.read && 'text-foreground',
                          notification.read && 'text-muted-foreground',
                        )}>
                          {notification.title}
                        </button>

                        {/* 删除按钮 */}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`${common('delete')}: ${notification.title}`}
                          className="relative size-7 shrink-0 text-muted-foreground hover:text-foreground"
                          onClick={(e) => removeNotification(notification.id, e)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>

                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {notification.message}
                      </p>

                      <p className="text-xs text-muted-foreground mt-1">
                        {formatTime(notification.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 底部 */}
        {notifications.length > 0 && (
          <>
            <hr />
            <div className="p-2">
              <Button
                variant="ghost"
                className="w-full justify-center text-xs hover:bg-muted"
                onClick={() => {
                  router.push('/account/notifications');
                  onOpenChange(false);
                }}
              >
                {t('showAll')}
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
