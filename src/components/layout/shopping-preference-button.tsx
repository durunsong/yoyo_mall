'use client';

import { marketLanguage } from '@/lib/regional';
import { useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/hooks/use-i18n';
import { switchTarget, type Locale } from '@/lib/i18n/locale';
import {
  resetPriceFilters,
  type ShoppingPreferences,
} from '@/lib/shopping-preferences';
import { withCartLock, refreshCart } from '@/lib/cart/sync';
import { loadDraft } from '@/lib/cart/guest';
import { formatCatalogPrice } from '@/lib/currency';
import type { reviewCart } from '@/lib/server/cart-review';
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
  const { locale, allLanguages: languages } = useI18n();
  const zh = locale === 'zh-CN';
  const ja = locale === 'ja-JP';
  const title = zh ? '购物偏好' : ja ? '購入設定' : 'Shopping preferences';
  const [review, setReview] =
    useState<Awaited<ReturnType<typeof reviewCart>>>(null);
  const syncing = useCartStore(
    state => state.syncStatus === 'syncing' || state.syncStatus === 'loading',
  );
  const couponCode = useCartStore(state => state.coupon?.code);
  const [forceReview, setForceReview] = useState(false);
  const stale = zh
    ? '购物车或价格已变化，请重新试算。'
    : ja
      ? 'カートまたは価格が変わりました。もう一度確認してください。'
      : 'Cart or prices changed. Please review again.';
  const amount = (price: number | null, code?: string) =>
    price !== null && code
      ? formatCatalogPrice(price, code, locale)
      : zh
        ? '不可售'
        : ja
          ? '購入不可'
          : 'Unavailable';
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
    setReview(null);
    setForceReview(false);
    if (next) {
      setFilters(
        resetPriceFilters(window.location, '', current.currency) !==
          window.location.search,
      );
      setCountry(current.country);
      setCurrency(current.currency);
      const target = current.markets.find(m => m.country === current.country);
      setLanguage(
        target?.languages
          ? marketLanguage(
              locale,
              target.languages,
              target.defaultLanguage ?? '',
            )
          : locale,
      );
      setError('');
    }
    setOpen(next);
  }
  async function confirm() {
    if (!market || !currency || request.current || loading) return;
    const cart = useCartStore.getState();
    const changed =
      country !== current.country || currency !== current.currency;
    if (
      (changed || review) &&
      (cart.owner !== current.owner || cart.syncStatus !== 'ready')
    ) {
      setReview(null);
      setError(stale);
      return;
    }
    const preview =
      !review && (forceReview || (changed && cart.items.length > 0));
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    try {
      const response = await withCartLock(() => {
        const latest = useCartStore.getState();
        if (latest.owner !== current.owner || controller.signal.aborted)
          throw new Error('owner changed');
        return fetch('/api/shopping-preferences', {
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
            draft: current.owner ? undefined : (loadDraft(null) ?? undefined),
            couponCode: latest.coupon?.code,
            preview,
            version: review?.version,
          }),
        });
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        if (result.error === 'CART_REVIEW') {
          setReview(null);
          setForceReview(true);
          setError(stale);
          void refreshCart();
          return;
        }
        if (response.status === 409) router.refresh();
        throw new Error('selection rejected');
      }
      if (preview) {
        setReview(result);
        return;
      }
      if (result.couponError) useCartStore.getState().clearCoupon();
      if (changed || review) void refreshCart();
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
        languages.map(item => item.code),
      );
      if (target !== pathname + search) window.location.assign(target + hash);
      else router.refresh();
    } catch {
      if (!controller.signal.aborted) {
        setReview(null);
        if (!preview) router.refresh();
        setError(
          zh
            ? '未能保存，请检查选项并重试。'
            : 'Could not save. Check your choices and retry.',
        );
      }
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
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
        <fieldset
          disabled={busy || !!review}
          className="grid gap-4 text-sm font-medium"
        >
          <label>
            {zh ? '配送至' : ja ? '配送先' : 'Ship to'}
            <select
              className={field}
              value={country}
              onChange={e => {
                const next = current.markets.find(
                  m => m.country === e.target.value,
                );
                setReview(null);
                setForceReview(false);
                if (next) {
                  setCountry(next.country);
                  if (next.languages)
                    setLanguage(
                      marketLanguage(
                        language,
                        next.languages,
                        next.defaultLanguage ?? '',
                      ),
                    );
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
            {zh ? '语言' : ja ? '言語' : 'Language'}
            <select
              className={field}
              value={language}
              onChange={e => setLanguage(e.target.value as Locale)}
            >
              {languages
                .filter(
                  l => !market?.languages || market.languages.includes(l.code),
                )
                .map(l => (
                  <option value={l.code} key={l.code}>
                    {l.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {zh ? '交易币种' : ja ? '取引通貨' : 'Transaction currency'}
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
        {review && (
          <section aria-live="polite" className="space-y-2 text-sm">
            <h3 className="font-semibold">
              {zh ? '购物车重新计价' : ja ? 'カートの価格を再確認' : 'Review cart prices'}
            </h3>
            {review.lines.map(line => (
              <div
                key={line.variantId ?? line.productId}
                className="border-t pt-2"
              >
                <p className="break-words">
                  {line.name ?? line.productId} · {line.sku} × {line.quantity}
                </p>
                <p className="tabular-nums">
                  {amount(line.before, line.beforeCurrency)} →{' '}
                  {amount(line.price, line.currency)}
                </p>
              </div>
            ))}
            {review.subtotal === null ? (
              <p role="alert">
                {zh
                  ? '不可售商品将保留，请移除或切换市场后再结算。'
                  : ja
                    ? '購入できない商品はカートに残ります。削除するか、市場を切り替えてから決済してください。'
                    : 'Unavailable items stay in your cart. Remove them or change market before checkout.'}
              </p>
            ) : (
              <p className="font-medium">
                {zh ? '商品小计' : ja ? '小計' : 'Subtotal'}:{' '}
                {amount(review.subtotal, review.currency)}
              </p>
            )}
            {review.couponError ? (
              <p role="alert">
                {couponCode}{' '}
                {zh
                  ? '不再适用，确认后请重新选券。'
                  : ja
                    ? 'は使えなくなりました。確認後に別のクーポンを選んでください。'
                    : 'no longer applies. Choose another coupon after confirming.'}
              </p>
            ) : (
              review.discount > 0 && (
                <p>
                  {zh ? '优惠' : ja ? '割引' : 'Discount'}:{' '}
                  {amount(review.discount, review.currency)}
                </p>
              )
            )}
          </section>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {filters && current.previous.split('.')[1] !== currency && (
          <p role="status" className="text-sm">
            {zh
              ? '切换币种将清除价格区间，其他筛选条件将保留。'
              : ja
                ? '通貨を切り替えると価格帯は解除され、ほかの絞り込みは残ります。'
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
            {zh ? '取消' : ja ? 'キャンセル' : 'Cancel'}
          </Button>
          <Button
            type="button"
            disabled={!market || busy || loading || syncing}
            onClick={confirm}
          >
            {review
              ? zh
                ? '应用新价格'
                : ja
                  ? '新しい価格を適用'
                  : 'Apply new prices'
              : zh
                ? '确认偏好'
                : ja
                  ? '設定を確認'
                  : 'Confirm preferences'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
