'use client';

import { useEffect, useRef, useState } from 'react';

export function useNotificationFeed<T>(scope: 'user' | 'admin', track?: (read: Promise<void>) => void) {
  const [notifications, setNotifications] = useState<T[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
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
        if (signal.aborted) return;
        const rows = scope === 'admin' ? data.notifications : data.data;
        if (!response.ok || !data.success || !Array.isArray(rows) || rows.some(row => row == null)) {
          setFailed(true);
          return;
        }
        setFailed(false);
        setNotifications(rows);
        setUnreadCount(data.unreadCount ?? 0);
      } catch (error) {
        if (!signal.aborted) {
          setFailed(true);
          console.error('加载通知失败:', error);
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    const read = refresh();
    track?.(read);
    const timer = scope === 'admin' ? setInterval(refresh, 60000) : undefined;
    return () => {
      clearInterval(timer);
      current.current?.abort();
    };
  }, [revision, scope, track]);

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
    failed,
    retry() {
      setLoading(true);
      setRevision(n => n + 1);
    },
    open,
    onOpenChange,
  };
}
