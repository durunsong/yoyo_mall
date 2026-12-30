'use client';

import { useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/hooks/use-i18n';
import { switchTarget, type Locale } from '@/lib/i18n/locale';
import {
  resetPriceFilters,
  type ShoppingPreferences,
} from '@/lib/shopping-preferences';
import { useCartStore } from '@/store/cart-store';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

export function ShoppingPreferenceButton() {
  const { preferences, locale } = useI18n();
  const { data, status } = useSession();
  if (
    !preferences ||
    (!preferences.markets.length && !preferences.invalid) ||
    (status !== 'loading' && (data?.user?.id ?? null) !== preferences.owner)
  )
    return null;
  return (
    <PreferenceDialog
      key={JSON.stringify([
        preferences.owner,
        preferences.previous,
        locale,
        preferences.markets,
      ])}
      current={preferences}
      loading={status === 'loading'}
    />
  );
}

function PreferenceDialog({
  current,
  loading,
}: {
  current: ShoppingPreferences;
  loading: boolean;
}) {
  const { locale, languages } = useI18n();
  const zh = locale === 'zh-CN';
  const title = zh ? '购物偏好' : 'Shopping preferences';
  const review = zh
    ? '请先确认购物车重新计价。'
    : 'Review your cart before changing prices.';
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState(false);
  const [country, setCountry] = useState(current.country);
  const [currency, setCurrency] = useState(current.currency);
  const [language, setLanguage] = useState(locale);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const market = current.markets.find(m => m.country === country);
  function toggle(next: boolean) {
    if (request.current) return;
    if (next) {
      setFilters(
        resetPriceFilters(window.location, '', current.currency) !==
          window.location.search,
      );
      setCountry(current.country);
      setCurrency(current.currency);
      setLanguage(locale);
      setError('');
    }
    setOpen(next);
  }
  async function confirm() {
    if (!market || !currency || request.current || loading) return;
    const cart = useCartStore.getState();
    if (
      (country !== current.country || currency !== current.currency) &&
      (cart.items.length ||
        cart.owner !== current.owner ||
        cart.syncStatus !== 'ready')
    ) {
      setError(review);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/shopping-preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          owner: current.owner,
          previous: current.previous,
          country,
          currency,
          locale: language,
          revision: market.revision,
        }),
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        if (result.error === 'CART_REVIEW') {
          setError(review);
          return;
        }
        if (response.status === 409) router.refresh();
        throw new Error('selection rejected');
      }
      setOpen(false);
      try {
        localStorage.setItem(
          'shopping:changed',
          JSON.stringify({ currency, at: Date.now() }),
        );
        if (!current.owner) localStorage.setItem('locale', language);
      } catch {
        /* Cookies remain authoritative. */
      }
      const { pathname, search, hash } = window.location;
      const target = switchTarget(
        pathname,
        resetPriceFilters(window.location, current.previous, currency),
        language,
      );
      if (target !== pathname + search) window.location.assign(target + hash);
      else router.refresh();
    } catch {
      if (!controller.signal.aborted)
        setError(
          zh
            ? '未能保存，请检查选项并重试。'
            : 'Could not save. Check your choices and retry.',
        );
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const field =
    'mt-1 block h-11 w-full rounded-md border bg-background px-3 text-base';
  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={title}
          title={title}
          disabled={loading}
        >
          <span>
            {current.invalid
              ? title
              : `${current.country} · ${current.currency}`}
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {zh
              ? '选择配送地区不会更改已保存的地址。'
              : 'Changing region will not edit saved addresses.'}
          </DialogDescription>
        </DialogHeader>
        {current.invalid && (
          <p role="alert">
            {zh
              ? '原偏好已不可用，请重新选择。'
              : 'Previous selection unavailable. Choose again.'}
          </p>
        )}
        <fieldset disabled={busy} className="grid gap-4 text-sm font-medium">
          <label>
            {zh ? '配送至' : 'Ship to'}
            <select
              className={field}
              value={country}
              onChange={e => {
                const next = current.markets.find(
                  m => m.country === e.target.value,
                );
                if (next) {
                  setCountry(next.country);
                  setCurrency(
                    next.country === current.country
                      ? current.currency
                      : next.preferred,
                  );
                  setError('');
                }
              }}
            >
              {!country && (
                <option value="" disabled>
                  —
                </option>
              )}
              {current.markets.map(m => (
                <option value={m.country} key={m.country}>
                  {m.name} ({m.country})
                </option>
              ))}
            </select>
          </label>
          <label>
            {zh ? '语言' : 'Language'}
            <select
              className={field}
              value={language}
              onChange={e => setLanguage(e.target.value as Locale)}
            >
              {languages.map(l => (
                <option value={l.code} key={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {zh ? '交易币种' : 'Transaction currency'}
            <select
              className={field}
              value={currency}
              disabled={!market}
              onChange={e => {
                setCurrency(e.target.value);
                setError('');
              }}
            >
              {market?.currencies.map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </fieldset>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {filters && current.previous.split('.')[1] !== currency && (
          <p role="status" className="text-sm">
            {zh
              ? '切换币种将清除价格区间，其他筛选条件将保留。'
              : 'Price filters will be cleared when changing currency. Other filters will be kept.'}
          </p>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => toggle(false)}
          >
            {zh ? '取消' : 'Cancel'}
          </Button>
          <Button
            type="button"
            disabled={!market || busy || loading}
            onClick={confirm}
          >
            {zh ? '确认偏好' : 'Confirm preferences'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
