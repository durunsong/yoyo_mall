'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import type { HomepageProduct } from '@/types/product';

const changed = 'storefront:recent-views';
const lifetime = 24 * 60 * 60 * 1000;
type View = { id: string; time: number };

// Tab-local navigation history only. Never persist product details or send IDs to a service.
function useHistoryKey() {
  const { preferences } = useStaticTranslations('home');
  return preferences?.owner ? changed + ':' + preferences.owner : changed;
}

function read(key: string): View[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem(key) ?? '[]');
    if (!Array.isArray(rows)) return [];
    const now = Date.now();
    const seen = new Set<string>();
    return rows.slice(0, 12).filter(row => {
      if (
        typeof row?.id !== 'string' ||
        !Number.isFinite(row.time) ||
        row.time > now ||
        now - row.time >= lifetime ||
        seen.has(row.id)
      )
        return false;
      seen.add(row.id);
      return true;
    });
  } catch {
    return [];
  }
}

function write(key: string, views: View[]) {
  try {
    if (views.length) sessionStorage.setItem(key, JSON.stringify(views));
    else sessionStorage.removeItem(key);
    window.dispatchEvent(new Event(changed));
  } catch {
    // Private browsing may disallow storage.
  }
}

export function RecordProductView({ productId }: { productId: string }) {
  const key = useHistoryKey();
  useEffect(() => {
    const older = read(key).filter(view => view.id !== productId);
    write(key, [{ id: productId, time: Date.now() }, ...older.slice(0, 11)]);
  }, [key, productId]);
  return null;
}

function subscribe(refresh: () => void) {
  window.addEventListener(changed, refresh);
  window.addEventListener('pageshow', refresh);
  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener('pageshow', refresh);
  };
}

export function useRecentlyViewed(
  enabled: boolean,
  products: Map<string, HomepageProduct>,
) {
  const key = useHistoryKey();
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (enabled ? JSON.stringify(read(key)) : '[]'),
    () => '[]',
  );
  const views: View[] = JSON.parse(snapshot);
  const last = views.at(-1)?.time;
  useEffect(() => {
    if (last == null) return;
    const timer = window.setTimeout(
      () => write(key, read(key)),
      last + lifetime - Date.now(),
    );
    return () => window.clearTimeout(timer);
  }, [last, key]);
  const items = views
    .flatMap(({ id }) => {
      const product = products.get(id);
      return product?.inStock ? [product] : [];
    })
    .slice(0, 4);
  return { items, clear: () => write(key, []) };
}
