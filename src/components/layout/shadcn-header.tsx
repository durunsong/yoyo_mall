/**
 * shadcn/ui Header组件
 * 网站顶部导航栏，使用shadcn/ui组件
 */

'use client';
import { localLink } from '@/lib/i18n/locale';

import { isAdmin } from '@/lib/admin-access';

import { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { Search, User, Menu, ShoppingCart, ShoppingBag, Heart, LifeBuoy, X, House, LayoutGrid, Compass, TicketPercent } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CountBadge } from '@/components/ui/count-badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from '@/components/ui/navigation-menu';
import { Separator } from '@/components/ui/separator';

import { AuthModalShadcn } from '@/components/auth/auth-modal-shadcn';
import { useAuthModal } from '@/hooks/use-auth-modal';
import { useSession, signOut } from 'next-auth/react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import ProductSearch from '@/components/products/product-search';
import { ShoppingPreferenceButton } from '@/components/layout/shopping-preference-button';
import LanguageSwitcher from '@/components/ui/language-switcher';
import { UserNotifications } from '@/components/layout/user-notifications';
import { AnnouncementBar } from '@/components/layout/announcement-bar';
import { useCartStore } from '@/store/cart-store';
import { useWishlistStore } from '@/store/wishlist-store';
import { toast } from 'sonner';
import { TawkToAPI } from '@/components/chat/tawk-to-widget';
import { MessageCircle } from 'lucide-react';
import { useServiceNavigation } from '@/hooks/use-footer-config';
import { SUPPORT_HREF } from '@/lib/navigation/support';

// 后台配置的扩展链接保留在主菜单，底栏仅显示核心购物入口。
const getNavItems = (tNav: (key: string) => string) => [
  { key: '/', label: tNav('home'), href: '/' },
  { key: '/products', label: tNav('products'), href: '/products' },
  { key: '/categories', label: tNav('categories'), href: '/categories' },
  { key: '/deals', label: tNav('deals'), href: '/deals' },
  // Admin 链接在渲染时按权限过滤
  { key: '/admin', label: tNav('admin'), href: '/admin' },
];

const dockIcons = { '/': House, '/products': LayoutGrid, '/categories': Compass, '/deals': TicketPercent };
const dockItem = 'flex min-w-0 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] leading-tight text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-emerald-800 dark:aria-[current=page]:text-emerald-300';

export function ShadcnHeader({ brand = 'Yobuy' }: { brand?: string }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false); // 移动端搜索状态
  const pathname = usePathname();
  const searchButton = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const { isOpen, defaultTab, openModal, closeModal } = useAuthModal();
  const { data: session, status } = useSession();
  // 使用 navigation 命名空间渲染导航文案，使用 common 渲染通用文案
  const { t: tNav, locale } = useStaticTranslations('navigation');
  const navigation = useServiceNavigation(locale);
  const { t: tCommon } = useStaticTranslations('common');

  // 获取购物车和心愿单数据
  const { items: cartItems, openCart } = useCartStore();
  const { items: wishlistItems } = useWishlistStore();
  
  // 计算购物车商品总数量
  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);
  const wishlistCount = wishlistItems.length;

  // 获取翻译后的导航项
  const navItems = getNavItems(tNav).map(item => item.href === '/admin' ? item : { ...item, href: localLink(locale, item.href), label: navigation.label(item.href, item.label) });

  const path = pathname === `/${locale}` ? '/' : pathname?.startsWith(`/${locale}/`) ? pathname.slice(locale.length + 1) : pathname;
  const activeSection = path?.startsWith('/categories/') ? '/categories' : path;
  const showDock = activeSection === '/account/wishlist' || Object.hasOwn(dockIcons, activeSection ?? '');
  const dockItems = navItems.filter(item => Object.hasOwn(dockIcons, item.key));

  navItems.push(
    ...navigation.pages.filter(page => page.header).map(page => ({
      key: page.id, href: page.href, label: page.name,
    })),
  );

  // 处理心愿单点击
  const handleWishlistClick = () => {
    if (status === 'loading') return;
    if (!session) {
      toast.error(tCommon('loginRequired') || '请先登录后查看心愿单');
      openModal('login');
      return;
    }
    router.push('/account/wishlist');
  };

  // 处理客服点击
  const handleCustomerServiceClick = () => {
    TawkToAPI.maximize();
  };

  const wishlistIcon = (
    <CountBadge id="header-wishlist-count" count={wishlistCount}>
      <Heart className={cn('size-5', wishlistCount > 0 && 'fill-rose-600 text-rose-600')} />
    </CountBadge>
  );

  return (
    <>
      {/* 公告栏 */}
      <AnnouncementBar />

      {/* 主导航栏 */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="flex h-15 items-center justify-between gap-2 sm:h-16 lg:h-[76px] xl:gap-5">
            {/* Logo */}
            <div className="flex items-center">
              <Link prefetch={false} href={`/${locale}`} className="flex items-center">
                <Image
                  src="/icons/web-logo.svg"
                  alt={brand}
                  width={160}
                  height={50}
                  priority
                  className="h-auto w-[64px] sm:w-[92px]"
                />
                <span className="sr-only">{brand}</span>
              </Link>
            </div>

            {/* 桌面端导航菜单 */}
            <NavigationMenu className="hidden min-w-0 flex-auto justify-start overflow-x-auto [scrollbar-width:none] lg:flex">
              <NavigationMenuList>
                    {navItems
                      .filter((item) => {
                        const role = session?.user?.role;
                        return item.href !== '/admin' ? true : isAdmin(role);
                      })
                      .map((item) => (
                      <NavigationMenuItem key={item.key}>
                        <NavigationMenuLink asChild>
                          {item.href === '/admin' ? (
                            <button
                              onClick={() => window.open('/admin', '_blank')}
                              className={`group inline-flex h-10 w-max items-center justify-center rounded-md px-2 py-2 text-sm font-medium xl:px-3 transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus:outline-none disabled:pointer-events-none disabled:opacity-50 ${
                                activeSection === item.key ? 'font-semibold text-emerald-800 dark:text-emerald-300' : 'bg-background'
                              }`}
                            >
                              {item.label}
                            </button>
                          ) : (
                            <Link 
                              href={item.href}
                              aria-current={activeSection === item.key ? 'page' : undefined}
                              className={`group inline-flex h-10 w-max items-center justify-center rounded-md px-2 py-2 text-sm font-medium xl:px-3 transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus:outline-none disabled:pointer-events-none disabled:opacity-50 ${
                                activeSection === item.key ? 'font-semibold text-emerald-800 dark:text-emerald-300' : 'bg-background'
                              }`}
                            >
                              {item.label}
                            </Link>
                          )}
                        </NavigationMenuLink>
                      </NavigationMenuItem>
                    ))}
              </NavigationMenuList>
            </NavigationMenu>

            {/* 搜索框 - 桌面端 */}
            <div className="hidden min-w-[14rem] max-w-md flex-1 lg:block">
              <ProductSearch placeholder={tNav('searchPlaceholder')} />
            </div>

            <button
              ref={searchButton}
              type="button"
              className="flex h-10 min-w-0 flex-1 items-center gap-1.5 rounded-full border border-emerald-950/5 bg-emerald-950/5 px-3 text-sm text-slate-600 hover:bg-emerald-950/10 lg:hidden dark:bg-muted dark:text-muted-foreground"
              onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
              aria-label={tNav('search')}
              aria-expanded={mobileSearchOpen}
            >
              <Search className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{tNav('searchPlaceholder')}</span>
            </button>

            <div className="flex shrink-0 items-center xl:gap-1">
              {/* 购物车按钮 */}
              <Button
                id="header-cart-target"
                variant="ghost"
                size="icon"
                className="relative h-12"
                onClick={openCart}
                aria-label={tNav('openCart')}
                aria-describedby={cartCount ? 'header-cart-count' : undefined}
              >
                <CountBadge id="header-cart-count" count={cartCount}>
                  <ShoppingBag className="size-5" />
                </CountBadge>
              </Button>

              {!showDock && (
                <Button
                  id="header-wishlist-target"
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  onClick={handleWishlistClick}
                  aria-label={tNav('wishlist')}
                  aria-describedby={wishlistCount ? 'header-wishlist-count' : undefined}
                >
                  {wishlistIcon}
                </Button>
              )}

              {/* 语言切换 - 仅桌面端显示 */}
              <div className="hidden items-center md:flex">
                <ShoppingPreferenceButton />
                <LanguageSwitcher mode="select" />
              </div>

              {/* 通知 - 仅登录用户显示 */}
              <UserNotifications />

              {/* 用户菜单 */}
              {status === 'loading' ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="hidden lg:flex"
                  disabled
                  aria-busy="true"
                  aria-label={tCommon('loading')}
                >
                  <User className="h-4 w-4" />
                </Button>
              ) : session?.user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="hidden gap-2 px-2 lg:flex"
                    >
                      <Avatar className="h-6 w-6">
                        <AvatarImage
                          src={session.user.avatar || session.user.image || '/avatars/default-avatar.svg'}
                          alt={session.user.name || 'User Avatar'}
                        />
                        <AvatarFallback>{(session.user?.name || 'U').slice(0, 1)}</AvatarFallback>
                      </Avatar>
                      <span className="sr-only xl:not-sr-only xl:max-w-24 xl:truncate">{session.user.name || session.user.email}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => router.push('/account')}>{tNav('profile')}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push('/account/orders')}>{tNav('orders')}</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => signOut({ 
                      callbackUrl: typeof window !== 'undefined' ? window.location.origin : '/', 
                    })}>{tCommon('logout')}</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => openModal('login')} className="hidden lg:flex">
                  <User className="mr-2 h-4 w-4" />
                  {tCommon('login')}
                </Button>
              )}

              {/* 移动端菜单按钮 */}
              <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={tNav('menu')} className="lg:hidden">
                    <Menu className="h-4 w-4" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="flex w-[min(92vw,360px)] flex-col px-4">
                  <SheetHeader>
                    <SheetTitle>{tNav('menu')}</SheetTitle>
                  </SheetHeader>
                  <div className="min-h-0 space-y-4 overflow-y-auto pb-6">
                    {/* 购物车和心愿单快捷按钮 */}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        className="relative flex-1 justify-start"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          openCart();
                        }}
                      >
                        <ShoppingCart className="mr-2 h-4 w-4" />
                        {tNav('cart')}
                        <CountBadge count={cartCount} inline />
                      </Button>
                      
                      <Button
                        variant="outline"
                        className="relative flex-1 justify-start"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleWishlistClick();
                        }}
                      >
                        <Heart className={`mr-2 h-4 w-4 ${wishlistCount > 0 ? 'fill-red-500 text-red-500' : ''}`} />
                        {tNav('wishlist')}
                        <CountBadge count={wishlistCount} inline />
                      </Button>
                    </div>

                    <Separator />

                    {/* 导航菜单 */}
                    <nav className="space-y-2">
                      {navItems
                        .filter((item) => {
                          const role = session?.user?.role;
                          return item.href !== '/admin' ? true : isAdmin(role);
                        })
                        .map((item) => 
                            item.href === '/admin' ? (
                              <button
                                key={item.key}
                                onClick={() => {
                                  setMobileMenuOpen(false);
                                  window.open('/admin', '_blank');
                                }}
                                className={`block w-full text-left rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground ${
                                  pathname === item.href ? 'bg-accent text-accent-foreground' : ''
                                }`}
                              >
                                {item.label}
                              </button>
                            ) : (
                              <Link
                                key={item.key}
                                href={item.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className={`block rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground ${
                                  pathname === item.href ? 'bg-accent text-accent-foreground' : ''
                                }`}
                              >
                                {item.label}
                              </Link>
                            ),
                      )}
                    </nav>

                    <Separator />

                    {/* 客服、帮助中心和语言切换 */}
                    <div className="space-y-2">
                      {/* 在线客服按钮 */}
                      <Button
                        variant="outline"
                        className="w-full justify-start"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleCustomerServiceClick();
                        }}
                      >
                        <MessageCircle className="mr-2 h-4 w-4 text-green-600" />
                        {tNav('liveChat')}
                      </Button>

                      {/* 帮助与客服 */}
                      <Button
                        variant="outline"
                        className="w-full justify-start"
                        asChild
                      >
                        <Link href={SUPPORT_HREF} onClick={() => setMobileMenuOpen(false)}>
                          <LifeBuoy className="mr-2 h-4 w-4 text-blue-600" />
                          {navigation.title('support')}
                        </Link>
                      </Button>

                      <ShoppingPreferenceButton />
                      {/* 语言切换 */}
                      <div className="flex items-center justify-between rounded-lg border p-3">
                        <span className="text-sm font-medium">{tNav('language')}</span>
                        <LanguageSwitcher mode="select" />
                      </div>
                    </div>

                    <Separator />

                    {/* 其他操作 */}
                    <div className="space-y-2">
                      {status === 'loading' ? null : session?.user ? (
                        <>
                          {/* 用户信息 */}
                          <div className="flex items-center gap-3 px-3">
                            <Avatar className="h-8 w-8">
                              <AvatarImage 
                                src={session.user.avatar || session.user.image || '/avatars/default-avatar.svg'}
                              />
                              <AvatarFallback>{(session.user?.name || 'U').slice(0, 1)}</AvatarFallback>
                            </Avatar>
                            <div className="text-sm">
                              <p className="font-medium leading-none">{session.user.name || session.user.email}</p>
                              {session.user.email && (
                                <p className="text-xs text-muted-foreground">{session.user.email}</p>
                              )}
                            </div>
                          </div>

                          <Button
                            variant="outline"
                            className="w-full justify-start"
                            onClick={() => {
                              setMobileMenuOpen(false);
                              router.push('/account');
                            }}
                          >
                            <User className="mr-2 h-4 w-4" />
                            {tNav('profile')}
                          </Button>

                          <Button
                            variant="outline"
                            className="w-full justify-start"
                            onClick={() => {
                              setMobileMenuOpen(false);
                              signOut({ 
                                callbackUrl: typeof window !== 'undefined' ? window.location.origin : '/', 
                              });
                            }}
                          >
                            {tCommon('logout')}
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline"
                          className="w-full justify-start"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            openModal('login');
                          }}
                        >
                          <User className="mr-2 h-4 w-4" />
                          {tCommon('login')}/{tCommon('register')}
                        </Button>
                      )}
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>

          {/* 移动端搜索框 - 在header内部，点击搜索按钮后显示 */}
          {mobileSearchOpen && (
            <div className="bg-background absolute inset-0 z-20 flex items-center justify-center gap-3 px-4 lg:hidden motion-safe:animate-in motion-safe:fade-in"
              onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) setMobileSearchOpen(false);
              }}
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  setMobileSearchOpen(false);
                  searchButton.current?.focus();
                }
              }}
            >
              <button
                type="button"
                className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-muted"
                aria-label={tCommon('close')}
                onClick={() => {
                  setMobileSearchOpen(false);
                  searchButton.current?.focus();
                }}
              >
                <X className="size-5" aria-hidden />
              </button>
              <ProductSearch
                autoFocus
                placeholder={tNav('searchPlaceholder')} 
                onSearch={() => setMobileSearchOpen(false)} 
                className="max-w-md flex-1 max-sm:[&>div:has(>[role=listbox])]:-left-12"
              />
            </div>
          )}
        </div>
      </header>

      {showDock && (
        <nav
          aria-label={tNav('menu')}
          className="shopping-dock fixed inset-x-0 bottom-0 z-40 grid min-h-15 grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_#073f3508] md:hidden"
        >
          {dockItems.map(item => {
            const Icon = dockIcons[item.key as keyof typeof dockIcons];
            const active = activeSection === item.key;
            return (
              <Link key={item.key} href={item.href} aria-current={active ? 'page' : undefined} className={dockItem}>
                <Icon className="size-5" strokeWidth={active ? 2.4 : 1.7} aria-hidden />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
          <button
            id="header-wishlist-target"
            type="button"
            className={dockItem}
            aria-current={path === '/account/wishlist' ? 'page' : undefined}
            aria-label={tNav('wishlist')}
            aria-describedby={wishlistCount ? 'header-wishlist-count' : undefined}
            onClick={handleWishlistClick}
          >
            {wishlistIcon}
            <span className="max-w-full truncate">{tNav('wishlist')}</span>
          </button>
        </nav>
      )}

      {/* 认证弹窗 */}
      <AuthModalShadcn open={isOpen} onClose={closeModal} defaultTab={defaultTab} />
    </>
  );
}
