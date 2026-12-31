/**
 * 用户通知中心页面
 * 显示所有通知消息
 */

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Bell, Package, Gift, Heart, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  LoadingRegion,
  NotificationItemSkeleton,
  NotificationsPageSkeleton,
} from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { cn } from '@/lib/utils';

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
  createdAt: Date;
}

// 通知图标映射
const notificationIcons: Record<NotificationType, typeof Bell> = {
  order: Package,
  system: Bell,
  promotion: Gift,
  wishlist: Heart,
};

// 通知颜色映射
const notificationColors: Record<NotificationType, string> = {
  order: 'text-blue-600 bg-blue-50',
  system: 'text-gray-600 bg-gray-50',
  promotion: 'text-pink-600 bg-pink-50',
  wishlist: 'text-red-600 bg-red-50',
};

export default function NotificationsPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  useEffect(() => {
    if (status === 'unauthenticated') router.push('/');
  }, [status, router]);
  if (status !== 'authenticated' || !session?.user?.id)
    return <NotificationsPageSkeleton items={5} />;
  return <Inbox key={session.user.id} />;
}

function Inbox() {
  const router = useRouter();
  const { t, locale } = useStaticTranslations('account');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState<'initial' | 'filter' | false>(
    'initial',
  );
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function loadNotifications() {
      try {
        setLoading(current => current || 'filter');
        const filterParam = filter === 'unread' ? '?filter=unread' : '';
        const response = await fetch(`/api/user/notifications${filterParam}`, {
          signal,
          cache: 'no-store',
        });
        const data = await response.json();

        if (signal.aborted) return;
        if (data.success) {
          // 将API返回的数据转换为Notification格式，确保createdAt是Date对象
          const formattedNotifications: Notification[] = (data.data || []).map(
            (n: Omit<Notification, 'createdAt'> & { createdAt: string }) => ({
              ...n,
              createdAt: new Date(n.createdAt),
            }),
          );
          setNotifications(formattedNotifications);
          setUnreadCount(data.unreadCount || 0);
        } else {
          toast.error(t('inbox.loadFailed'));
        }
      } catch {
        if (!signal.aborted) toast.error(t('inbox.loadFailed'));
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void loadNotifications();
    return () => controller.abort();
  }, [filter, t]);

  const formatTime = (date: Date) =>
    date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });

  // 标记为已读
  const markAsRead = async (id: string) => {
    try {
      const response = await fetch(`/api/user/notifications/${id}/read`, {
        method: 'POST',
      });
      const data = await response.json();

      if (data.success) {
        setNotifications(prev =>
          prev.map(n => (n.id === id ? { ...n, read: true } : n)),
        );
        setUnreadCount(prev => Math.max(0, prev - 1));
      } else {
        toast.error(t('inbox.failed'));
      }
    } catch (error) {
      console.error('标记已读失败:', error);
      toast.error(t('inbox.failed'));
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
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        setUnreadCount(0);
        toast.success(t('inbox.readAll'));
      } else {
        toast.error(t('inbox.failed'));
      }
    } catch (error) {
      console.error('标记已读失败:', error);
      toast.error(t('inbox.failed'));
    }
  };

  // {t('inbox.remove')}
  const deleteNotification = async (id: string) => {
    try {
      const response = await fetch(`/api/user/notifications/${id}`, {
        method: 'DELETE',
      });
      const data = await response.json();

      if (data.success) {
        const deletedNotification = notifications.find(n => n.id === id);
        setNotifications(prev => prev.filter(n => n.id !== id));
        // 如果删除的是未读通知，更新未读数量
        if (deletedNotification && !deletedNotification.read) {
          setUnreadCount(prev => Math.max(0, prev - 1));
        }
        toast.success(t('inbox.deleted'));
      } else {
        toast.error(t('inbox.failed'));
      }
    } catch (error) {
      console.error('删除通知失败:', error);
      toast.error(t('inbox.failed'));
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
    }
  };

  // 过滤通知（API已经根据filter返回了过滤后的数据）
  const filteredNotifications =
    filter === 'unread' ? notifications.filter(n => !n.read) : notifications;

  if (loading === 'initial') {
    return <NotificationsPageSkeleton items={5} />;
  }

  return (
    <Tabs
      className="container mx-auto max-w-4xl px-4 py-8"
      value={filter}
      onValueChange={value => {
        setLoading('filter');
        setFilter(value === 'unread' ? 'unread' : 'all');
      }}
    >
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Bell className="h-6 w-6 text-blue-600" />
              <CardTitle>{t('inbox.title')}</CardTitle>
              {unreadCount > 0 && (
                <Badge variant="destructive">
                  {unreadCount} {t('inbox.unread')}
                </Badge>
              )}
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <TabsList aria-label={t('inbox.title')}>
                <TabsTrigger value="all">{t('inbox.all')}</TabsTrigger>
                <TabsTrigger value="unread">{t('inbox.unread')}</TabsTrigger>
              </TabsList>
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!!loading}
                  onClick={markAllAsRead}
                  className="cursor-pointer"
                >
                  {t('inbox.markAll')}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <TabsContent value={filter} aria-busy={!!loading} className="mt-0">
            {loading ? (
              <LoadingRegion>
                {Array.from({ length: 5 }, (_, i) => (
                  <NotificationItemSkeleton key={i} />
                ))}
              </LoadingRegion>
            ) : filteredNotifications.length === 0 ? (
              <div className="py-12 text-center">
                <Bell className="mx-auto mb-3 h-12 w-12 text-gray-300" />
                <p className="text-gray-500">
                  {filter === 'unread' ? t('inbox.caughtUp') : t('inbox.empty')}
                </p>
              </div>
            ) : (
              <div className="space-y-0">
                {filteredNotifications.map((notification, index) => {
                  const Icon = notificationIcons[notification.type];
                  const colorClass = notificationColors[notification.type];
                  const isLast = index === filteredNotifications.length - 1;

                  return (
                    <div
                      key={notification.id}
                      className={cn(
                        'group relative p-4 transition-colors hover:bg-gray-50',
                        !notification.read && 'bg-blue-50/50',
                        // 添加阴影，最后一个不要
                        !isLast && 'mb-2 shadow-sm',
                      )}
                    >
                      {/* 未读标记 */}
                      {!notification.read && (
                        <div className="absolute top-1/2 left-2 h-2 w-2 -translate-y-1/2 rounded-full bg-blue-600" />
                      )}

                      <div className="flex items-start gap-4 pl-4">
                        {/* 图标 */}
                        <div
                          className={cn(
                            'flex-shrink-0 rounded-full p-2',
                            colorClass,
                          )}
                        >
                          <Icon className="h-5 w-5" />
                        </div>

                        {/* 内容 */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1">
                              <h3
                                className={cn(
                                  'mb-1 text-sm font-medium',
                                  !notification.read
                                    ? 'text-gray-900'
                                    : 'text-gray-600',
                                )}
                              >
                                <button
                                  type="button"
                                  className="cursor-pointer text-start after:absolute after:inset-0"
                                  onClick={() =>
                                    handleNotificationClick(notification)
                                  }
                                >
                                  {notification.title}
                                </button>
                              </h3>
                              <p className="line-clamp-2 text-sm text-gray-500">
                                {notification.message}
                              </p>
                              <p className="mt-2 text-xs text-gray-400">
                                {formatTime(notification.createdAt)}
                              </p>
                            </div>

                            {/* 删除按钮 */}
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={t('inbox.remove')}
                              className="relative cursor-pointer"
                              onClick={e => {
                                e.stopPropagation();
                                deleteNotification(notification.id);
                              }}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>
        </CardContent>
      </Card>
    </Tabs>
  );
}
