'use client';

import { useEffect, useRef, useState } from 'react';

export function useNotificationFeed<T>(scope: 'user' | 'admin') {
  const [notifications, setNotifications] = useState<T[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const current = useRef<AbortController | null>(null);

  const [revision, setRevision] = useState(0);
  useEffect(() => {
    async function refresh() {
      current.current?.abort();
      const request = new AbortController();
      current.current = request;
      const { signal } = request;
      try {
        const response = await fetch(`/api/${scope}/notifications`, { signal });
        const data = await response.json();
        if (!response.ok || !data.success || signal.aborted) return;
        setNotifications(
          (scope === 'admin' ? data.notifications : data.data) ?? [],
        );
        setUnreadCount(data.unreadCount ?? 0);
      } catch (error) {
        if (!signal.aborted) console.error('加载通知失败:', error);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void refresh();
    const timer = scope === 'admin' ? setInterval(refresh, 60000) : undefined;
    return () => {
      clearInterval(timer);
      current.current?.abort();
    };
  }, [revision, scope]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) setRevision(n => n + 1);
  }

  // A pending list response must not undo a successful read/delete action.
  function updateNotifications(update: (prev: T[]) => T[]) {
    current.current?.abort();
    setLoading(false);
    setNotifications(update);
  }

  return {
    notifications,
    updateNotifications,
    unreadCount,
    setUnreadCount,
    loading,
    open,
    onOpenChange,
  };
}
