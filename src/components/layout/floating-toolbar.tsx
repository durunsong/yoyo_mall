/**
 * 浮动工具栏组件
 * 固定在页面右侧的快捷操作工具栏
 * 参考 kakobuy.com 设计
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  ShoppingCart,
  Heart,
  ArrowUp,
  Minus,
  Plus,
  Trash2,
  MessageCircle,
  LifeBuoy,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  CartStatus,
  useCartLine,
  useCartStatus,
} from '@/components/cart/cart-sync';
import { useCartStore } from '@/store/cart-store';
import { useWishlistStore } from '@/store/wishlist-store';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { toast } from 'sonner';
import { TawkToAPI } from '@/components/chat/tawk-to-widget';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card';
import { CountBadge } from '@/components/ui/count-badge';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import { Separator } from '@/components/ui/separator';
import {
  useSystemSettings,
  getCurrencySymbol,
} from '@/hooks/use-system-settings';
import { SUPPORT_HREF } from '@/lib/navigation/support';

const toolbarShellClass =
  'fixed right-3 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-center rounded-2xl bg-background py-1 shadow-[0_8px_32px_rgba(16,40,36,0.10)] ring-1 ring-border md:right-4 md:flex';
const toolbarButtonClass =
  'relative mx-auto flex size-12 items-center justify-center rounded-xl transition-colors';

// Only the clock needs to re-render every second, not the cart preview.
function ToolbarClock() {
  const { locale } = useStaticTranslations('layout');
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setCurrentTime(new Date());
    const frame = requestAnimationFrame(tick);
    const timer = setInterval(tick, 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  }, []);
  return (
    <div className="bg-muted/60 text-muted-foreground mx-1 mb-1 w-16 rounded-xl py-2 text-center text-[10px] leading-snug tabular-nums">
      <div>UTC+8</div>
      <div>
        {currentTime?.toLocaleDateString(locale, {
          timeZone: 'Asia/Shanghai',
          month: 'short',
          day: 'numeric',
        }) ?? '—'}
      </div>
      <div className="text-foreground mt-1 text-[11px] font-semibold">
        {currentTime?.toLocaleTimeString(locale, {
          timeZone: 'Asia/Shanghai',
          hourCycle: 'h23',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) ?? '--:--:--'}
      </div>
    </div>
  );
}

export function FloatingToolbar() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const { openModal } = useAuthModal();
  const { t } = useStaticTranslations('layout');
  const [showScrollTop, setShowScrollTop] = useState(false); // 是否显示返回顶部

  // 使用Zustand store - 确保在客户端正确读取
  const { items } = useCartStore();
  const wishlistItems = useWishlistStore(state => state.items);

  // 获取系统设置的货币符号
  const { settings } = useSystemSettings();
  const currencySymbol = getCurrencySymbol(settings.defaultCurrency);

  // 购物车数量 - 只在客户端水合完成后计算
  const syncStatus = useCartStatus();
  const cartCount = items.reduce((total, item) => total + item.quantity, 0);

  const wishlistCount = wishlistItems.length;

  // 监听滚动显示返回顶部按钮
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 300);
    };

    // 添加滚动监听
    window.addEventListener('scroll', handleScroll);

    // 初始检查
    handleScroll();

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // 跳转到购物车
  const handleCartClick = () => {
    // 购物车不需要登录,游客也可以使用
    router.push('/cart');
  };

  // 跳转到心愿单
  const handleWishlistClick = () => {
    // 心愿单需要登录
    if (status === 'loading') return;
    if (!session) {
      toast.error(t('toolbar.toast.loginWishlist'));
      openModal('login');
      return;
    }
    router.push('/account/wishlist');
  };

  const changeLine = useCartLine();

  // 返回顶部
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  return (
    <div className={toolbarShellClass}>
      <ToolbarClock />

      {/* 购物车按钮 - 带悬停卡片 */}
      <HoverCard openDelay={200}>
        <HoverCardTrigger asChild>
          <div className="relative w-16">
            <button
              id="toolbar-cart-target"
              onClick={handleCartClick}
              className={cn(toolbarButtonClass, 'hover:bg-muted')}
              aria-describedby={cartCount ? 'toolbar-cart-count' : undefined}
              aria-label={t('toolbar.viewCart')}
            >
              <CountBadge id="toolbar-cart-count" count={cartCount}>
                <ShoppingCart className="size-5" />
              </CountBadge>
            </button>
          </div>
        </HoverCardTrigger>
        <HoverCardContent
          side="left"
          align="start"
          className="w-80 p-0"
          sideOffset={8}
        >
          <div className="p-4">
            <h3 className="mb-3 text-lg font-semibold">
              {t('toolbar.cartTitle', { count: cartCount })}
            </h3>

            {(syncStatus === 'loading' && !items.length) || syncStatus === 'error' || syncStatus === 'review' ? (
              <CartStatus view="preview" />
            ) : items.length === 0 ? (
              <div className="py-8 text-center">
                <div className="bg-muted text-muted-foreground mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full">
                  <ShoppingCart className="h-7 w-7" aria-hidden="true" />
                </div>
                <p className="text-muted-foreground text-sm font-semibold">
                  {t('toolbar.cartEmptyTitle')}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {t('toolbar.cartEmptyDescription')}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {t('toolbar.cartEmptySuggestion')}
                </p>
              </div>
            ) : (
              <>
                <div className="scrollbar-thin max-h-80 divide-y overflow-y-auto">
                  {items.slice(0, 5).map(item => (
                    <div
                      key={item.id}
                      className="relative flex gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <button
                        onClick={() => changeLine(item.id, 0)}
                        className="text-muted-foreground absolute right-0 grid size-7 place-items-center rounded-full transition-colors hover:bg-rose-500/10 hover:text-rose-600"
                        title={t('toolbar.tooltip.remove')}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>

                      <div className="bg-muted text-muted-foreground relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl">
                        {item.image ? (
                          <Image
                            src={item.image}
                            alt={item.name}
                            fill
                            className="object-cover"
                            sizes="80px"
                          />
                        ) : (
                          <ShoppingCart aria-hidden className="size-6" />
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <p className="line-clamp-2 pr-8 text-sm leading-snug font-medium [overflow-wrap:anywhere]">
                            {item.name}
                          </p>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          {/* 数量加减按钮 */}
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() =>
                                changeLine(
                                  item.id,
                                  Math.max(1, item.quantity - 1),
                                )
                              }
                              disabled={item.quantity <= 1}
                              className="bg-muted grid size-7 place-items-center rounded-full transition-colors hover:bg-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-50"
                              title={t('toolbar.tooltip.decrease')}
                            >
                              <Minus className="h-3 w-3" />
                            </button>

                            <span className="min-w-6 text-center text-sm font-medium tabular-nums">
                              {item.quantity}
                            </span>

                            <button
                              onClick={() =>
                                changeLine(item.id, item.quantity + 1)
                              }
                              className="bg-muted grid size-7 place-items-center rounded-full transition-colors hover:bg-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-50"
                              title={t('toolbar.tooltip.increase')}
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          {/* 价格 */}
                          <div className="ml-auto min-w-0 text-right [overflow-wrap:anywhere] tabular-nums">
                            <div className="text-muted-foreground text-xs">
                              {currencySymbol}
                              {Number(item.price || 0).toFixed(2)}
                            </div>
                            <div className="text-sm font-semibold">
                              {currencySymbol}
                              {(
                                Number(item.price || 0) * item.quantity
                              ).toFixed(2)}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {items.length > 5 && (
                    <p className="text-muted-foreground text-center text-xs font-medium">
                      {t('toolbar.cartMore', { count: items.length - 5 })}
                    </p>
                  )}
                </div>

                <Separator className="my-4" />

                <div className="space-y-2 tabular-nums">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {t('toolbar.cartItemsLabel')}:
                    </span>
                    <span className="text-foreground font-medium">
                      {t('toolbar.cartItemsValue', { count: cartCount })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-foreground text-base font-semibold">
                      {t('toolbar.cartTotalLabel')}:
                    </span>
                    <span className="text-xl font-semibold">
                      {currencySymbol}
                      {items
                        .reduce(
                          (sum, item) =>
                            sum + Number(item.price || 0) * item.quantity,
                          0,
                        )
                        .toFixed(2)}
                    </span>
                  </div>
                </div>

                <Button
                  className="mt-4 w-full rounded-full bg-emerald-950 text-white hover:bg-emerald-800 dark:bg-emerald-200 dark:text-emerald-950"
                  onClick={handleCartClick}
                >
                  {t('toolbar.viewCart')}
                </Button>
              </>
            )}
          </div>
        </HoverCardContent>
      </HoverCard>

      <div className="w-16">
        <button
          id="toolbar-wishlist-target"
          onClick={handleWishlistClick}
          className={cn(toolbarButtonClass, 'hover:bg-rose-500/10')}
          aria-label={t('wishlistLabel')}
          aria-describedby={
            wishlistCount ? 'toolbar-wishlist-count' : undefined
          }
        >
          <CountBadge id="toolbar-wishlist-count" count={wishlistCount}>
            <Heart
              className={cn(
                'size-5',
                wishlistCount > 0 && 'fill-rose-600 text-rose-600',
              )}
            />
          </CountBadge>
        </button>
      </div>

      {/* 在线客服按钮 */}
      <div className="relative w-16">
        <button
          onClick={() => TawkToAPI.maximize()}
          className={cn(toolbarButtonClass, 'hover:bg-emerald-500/10')}
          aria-label={t('liveChat')}
          title={t('liveChat')}
        >
          <div className="relative">
            {/* 使用自定义客服图标 */}
            <MessageCircle className="size-5 text-emerald-600" />
            {/* 在线状态指示器 */}
            <span className="border-background absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 bg-emerald-500"></span>
          </div>
        </button>
      </div>

      {/* 返回顶部按钮 - 仅在滚动时显示 */}
      {showScrollTop && (
        <div className="w-16">
          <button
            onClick={scrollToTop}
            className={cn(toolbarButtonClass, 'animate-fade-in hover:bg-muted')}
            aria-label={t('toolbar.tooltip.scrollTop')}
            title={t('toolbar.tooltip.scrollTop')}
          >
            <ArrowUp className="size-5" />
          </button>
        </div>
      )}

      {/* 帮助与客服入口 - 底部 */}
      <div className="w-16">
        <button
          onClick={() => router.push(SUPPORT_HREF)}
          aria-label={t('toolbar.support')}
          title={t('toolbar.support')}
          className={cn(toolbarButtonClass, 'hover:bg-muted')}
        >
          <LifeBuoy className="size-5" />
        </button>
      </div>
    </div>
  );
}
