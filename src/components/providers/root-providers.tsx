/**
 * 根提供者组件
 * 包装整个应用的全局提供者
 */

'use client';

import { resetPriceFilters, type ShoppingPreferences } from '@/lib/shopping-preferences';
import { useSession } from 'next-auth/react';
import React from 'react';
import { StorefrontContext, type Locale } from '@/hooks/use-i18n';
import { useRouter } from 'next/navigation';
import { isLocale } from '@/lib/i18n/locale';
import type { TranslationDictionary } from '@/lib/i18n/dictionary';
import { AuthProvider } from './auth-provider';
import type { Session } from 'next-auth';
import { Toaster } from '@/components/ui/sonner';
import { CartSync } from '@/components/cart/cart-sync';
import { WishlistSync } from '@/components/wishlist/wishlist-sync';
import { TawkToWidget } from '@/components/chat/tawk-to-widget';

interface RootProvidersProps {
  children: React.ReactNode;
  authEnabled: boolean;
  session?: Session | null;
  locale: Locale;
  available?: Locale[];
  languageNames?: Record<string, string>;
  preferences?: ShoppingPreferences;
  dictionaries: Record<string, TranslationDictionary>;
}

function PreferenceSync({ owner, previous }: Pick<ShoppingPreferences, 'owner' | 'previous'>) {
  const { data, status } = useSession();
  const sessionOwner = data?.user?.id ?? null;
  const router = useRouter();
  React.useEffect(() => {
    if (status !== 'loading' && sessionOwner !== owner) router.refresh();
  }, [status, sessionOwner, owner, router]);
  React.useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (event.key !== 'shopping:changed') return;
      const { pathname, search, hash } = window.location;
      let currency;
      try { currency = JSON.parse(event.newValue ?? 'null')?.currency; } catch { /* Older tabs broadcast only a timestamp. */ }
      const next = resetPriceFilters(window.location, previous, currency);
      if (search !== next) window.location.replace(pathname + next + hash);
      else router.refresh();
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [router, previous]);
  return null;
}

export function RootProviders({
  children,
  authEnabled,
  session,
  locale,
  available,
  languageNames,
  preferences,
  dictionaries,
}: RootProvidersProps) {
  const router = useRouter();
  React.useEffect(() => {
    // Existing browsers may have only the pre-cookie preference. Never override an explicit URL.
    if (
      preferences?.owner ||
      isLocale(window.location.pathname.split('/')[1], available) ||
      isLocale(new URLSearchParams(window.location.search).get('lang'), available) ||
      document.cookie
        .split('; ')
        .some(item => item.startsWith('locale=') && isLocale(item.slice(7), available))
    )
      return;
    try {
      const saved = localStorage.getItem('locale');
      if (!isLocale(saved, available)) return;
      document.cookie = `locale=${saved}; Path=/; Max-Age=31536000; SameSite=Lax`;
      if (
        saved !== locale &&
        document.cookie.split('; ').includes(`locale=${saved}`)
      )
        router.refresh();
    } catch {
      /* Storage is optional; the server locale remains valid. */
    }
  }, [router, locale, available, preferences?.owner]);
  return (
    <StorefrontContext.Provider value={{ locale, dictionaries, available, languageNames, preferences }}>
      <AuthProvider authEnabled={authEnabled} session={session}>
        {preferences && <PreferenceSync owner={preferences.owner} previous={preferences.previous} />}
        {children}
        <Toaster position="top-right" offset={56} gap={8} visibleToasts={4} richColors closeButton />
        {/* 购物车数据同步 */}
        <CartSync />
        {/* 心愿单数据同步 */}
        <WishlistSync />
        {/* Tawk.to 在线客服 */}
        <TawkToWidget />
      </AuthProvider>
    </StorefrontContext.Provider>
  );
}
