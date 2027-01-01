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
  MessageCircle,
  LifeBuoy,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  CartStatus,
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
import { CartLines } from '@/components/cart/cart-lines';
import { cartCurrency, formatCurrency } from '@/lib/currency';
import { Separator } from '@/components/ui/separator';
import { SUPPORT_HREF } from '@/lib/navigation/support';

const toolbarShellClass =
  'fixed right-3 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-center rounded-2xl bg-background py-1 shadow-[0_8px_32px_rgba(16,40,36,0.10)] ring-1 ring-border md:right-2 md:flex 2xl:right-5';
const toolbarButtonClass =
  'relative mx-auto flex size-11 items-center justify-center rounded-xl transition-colors';

export function FloatingToolbar() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const { openModal } = useAuthModal();
  const { t, preferences } = useStaticTranslations('layout');
  const format = preferences?.markets.find(m => m.country === preferences.country)?.format;
  const [showScrollTop, setShowScrollTop] = useState(false); // 是否显示返回顶部

  // 使用Zustand store - 确保在客户端正确读取
  const { items } = useCartStore();
  const wishlistItems = useWishlistStore(state => state.items);

  const currency = cartCurrency(items);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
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


  // 返回顶部
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };

  return (
    <div className={toolbarShellClass}>
      {/* 购物车按钮 - 带悬停卡片 */}
      <HoverCard openDelay={200}>
        <HoverCardTrigger asChild>
          <div className="relative w-13">
            <button
              id="toolbar-cart-target"
              onClick={handleCartClick}
              className={cn(toolbarButtonClass, 'hover:bg-muted')}
              aria-describedby={cartCount ? 'toolbar-cart-count' : undefined}
              aria-label={t('toolbar.viewCart')}
              title={t('toolbar.viewCart')}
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
          className="w-96 p-0"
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
                  <CartLines preview items={items.slice(0, 5)} format={format} />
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
                      {currency ? formatCurrency(subtotal, currency, {}, format) : '—'}
                    </span>
                  </div>
                </div>

                <Button
                  className="mt-4 w-full rounded-full hover:bg-emerald-800 hover:text-white"
                  onClick={handleCartClick}
                >
                  {t('toolbar.viewCart')}
                </Button>
              </>
            )}
          </div>
        </HoverCardContent>
      </HoverCard>

      <div className="w-13">
        <button
          id="toolbar-wishlist-target"
          onClick={handleWishlistClick}
          className={cn(toolbarButtonClass, 'hover:bg-rose-500/10')}
          aria-label={t('wishlistLabel')}
          title={t('wishlistLabel')}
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
      <div className="relative w-13">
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
        <div className="w-13">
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
      <div className="w-13">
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
