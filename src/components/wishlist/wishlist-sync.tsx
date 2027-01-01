'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { useWishlistStore } from '@/store/wishlist-store';

type Row = {
  id: string;
  createdAt: string;
  product: {
    id: string;
    name: string;
    price: number;
    images?: { url: string }[];
  };
};

export function applyWishlist(rows: Row[]) {
  useWishlistStore.setState({
    items: rows.map(({ id, createdAt, product }) => ({
      id,
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      image: product.images?.[0]?.url || '',
      addedAt: new Date(createdAt),
    })),
  });
}

export function WishlistSync() {
  const { data, status } = useSession();
  const owner = status === 'authenticated' && data?.user?.id;
  const { locale, preferences } = useStaticTranslations('account');
  useEffect(() => {
    useWishlistStore.getState().clearWishlist();
    if (!owner) return;
    const controller = new AbortController();
    const { signal } = controller;
    const initial = useWishlistStore.getState().items;
    async function sync() {
      const response = await fetch('/api/wishlist', {
        cache: 'no-store',
        signal,
      });
      if (!response.ok) return;
      const { data, success } = await response.json();
      if (signal.aborted || !success || !Array.isArray(data)) return;
      // A page read or mutation may have already replaced this snapshot.
      if (initial === useWishlistStore.getState().items) applyWishlist(data);
    }
    void sync().catch(() => {
      /* Never restore another account's cache on failure. */
    });
    return () => controller.abort();
  }, [owner, locale, preferences?.previous]);
  return null;
}
