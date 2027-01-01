'use client';

import { localeCode } from '@/lib/i18n/publication';
import { Workbench } from '@/app/admin/translations/workbench';
import { useContext, useEffect, useRef, useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { StorefrontContext, useI18n } from '@/hooks/use-i18n';
import common from '../../../public/locales/zh-CN/common.json';
import orders from '../../../public/locales/zh-CN/orders.json';
import checkout from '../../../public/locales/zh-CN/checkout.json';
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { adminEntries, currentEntry } from '@/lib/admin-navigation';
import { useSearchParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  BarChart3,
  Settings,
  Menu,
  PanelLeft,
  RefreshCw,
  Maximize,
  Minimize,
  ChevronDown,
  LogOut,
  User,
  Home,
  Layout,
  Languages,
  Mail,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { PageRefreshContext, usePageRefresh } from './page-refresh';
import { AdminBackToTop } from '@/components/admin/admin-back-to-top';
import { AdminSearch } from '@/components/admin/admin-search';
import { AdminNotifications } from '@/components/admin/admin-notifications';

function navigateFlyout(event: React.KeyboardEvent<HTMLDivElement>) {
  const { key, currentTarget, target } = event;
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
  event.preventDefault();
  const links = Array.from(currentTarget.querySelectorAll('a'));
  const index = links.indexOf(target as HTMLAnchorElement);
  if (key === 'Home') links[0]?.focus();
  else if (key === 'End') links.at(-1)?.focus();
  else
    links.at((index + (key === 'ArrowDown' ? 1 : -1)) % links.length)?.focus();
}

function Navigation({
  role,
  close,
  compact = false,
}: {
  role: string;
  close?: () => void;
  compact?: boolean;
}) {
  const { locale } = useI18n();
  const zh = locale === 'zh-CN';
  const entries = adminEntries(role, locale);
  const path = usePathname() ?? '/';
  const params = useSearchParams();
  const active = currentEntry(entries, `${path}?${params}`);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [flyout, setFlyout] = useState<{
    group: string;
    pinned: boolean;
  } | null>(null);
  const initialItem = useRef<HTMLAnchorElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancelTimer = () => clearTimeout(timer.current);
  useEffect(() => cancelTimer, [compact]);

  function preview(group: string) {
    cancelTimer();
    if (flyout?.group !== group) {
      timer.current = setTimeout(
        () => setFlyout({ group, pinned: false }),
        100,
      );
    }
  }

  function leave() {
    cancelTimer();
    if (flyout && !flyout.pinned) {
      timer.current = setTimeout(() => setFlyout(null), 200);
    }
  }

  const icons = {
    desk: LayoutDashboard,
    products: Package,
    orders: ShoppingCart,
    customers: Users,
    marketing: Mail,
    store: Layout,
    languages: Languages,
    data: BarChart3,
    system: Settings,
  };
  return (
    <>
      <div
        className={`flex h-16 shrink-0 items-center overflow-hidden border-b whitespace-nowrap ${compact ? 'justify-center px-2' : 'gap-3 px-5'}`}
        title={compact ? (zh ? '管理后台' : 'Admin') : undefined}
      >
        {compact ? (
          <Image
            src="/icons/web-icon.svg"
            alt="Yobuy"
            width={32}
            height={32}
            className="size-8 object-contain"
          />
        ) : (
          <>
            <Image
              src="/icons/web-logo.svg"
              alt="Yobuy"
              width={100}
              height={32}
              className="h-7 w-auto"
            />
            <span className="text-sm font-semibold">
              {zh ? '管理后台' : 'Admin'}
            </span>
          </>
        )}
      </div>
      <nav
        className={`flex-1 overflow-x-hidden overflow-y-auto py-3 ${compact ? 'px-2' : 'px-3'}`}
        aria-label={zh ? '后台导航' : 'Admin navigation'}
      >
        {Array.from(new Set(entries.map(e => e.group))).map(group => {
          const items = entries.filter(e => e.group === group);
          const Icon = icons[group];
          if (compact) {
            const first = items[0];
            const iconClass = `mx-auto mb-1 flex size-11 items-center justify-center rounded-lg transition-colors hover:bg-muted data-[state=open]:bg-muted ${active?.group === group ? 'bg-emerald-600/10 text-emerald-800 dark:text-emerald-300' : 'text-muted-foreground hover:text-foreground'}`;
            if (items.length === 1) {
              return (
                <Link
                  key={group}
                  href={first.url}
                  prefetch={false}
                  title={first.title}
                  aria-label={first.title}
                  aria-current={first === active ? 'page' : undefined}
                  className={iconClass}
                >
                  <Icon className="size-5" />
                </Link>
              );
            }
            const open = flyout?.group === group;
            const initial = active?.group === group ? active : first;
            function pin() {
              cancelTimer();
              setFlyout({ group, pinned: true });
            }
            return (
              <Popover
                key={group}
                open={open}
                onOpenChange={next => {
                  if (next) pin();
                  else if (open) setFlyout(null);
                }}
              >
                <PopoverTrigger
                  className={iconClass}
                  aria-label={first.parent}
                  aria-haspopup="menu"
                  onMouseEnter={() => preview(group)}
                  onMouseLeave={leave}
                  onClick={event => {
                    if (open && !flyout.pinned) {
                      event.preventDefault();
                      pin();
                    }
                  }}
                  onKeyDown={event => {
                    if (['ArrowDown', 'Enter', ' '].includes(event.key)) {
                      event.preventDefault();
                      pin();
                      if (open) initialItem.current?.focus();
                    }
                  }}
                >
                  <Icon className="size-5" />
                </PopoverTrigger>
                <PopoverContent
                  role="menu"
                  aria-label={first.parent}
                  side="right"
                  align="start"
                  sideOffset={24}
                  collisionPadding={8}
                  className="relative hidden w-44 p-0 before:absolute before:inset-y-0 before:right-full before:w-6 lg:block"
                  onMouseEnter={cancelTimer}
                  onMouseLeave={leave}
                  onOpenAutoFocus={event => {
                    event.preventDefault();
                    if (flyout?.pinned) initialItem.current?.focus();
                  }}
                  onCloseAutoFocus={event => {
                    if (document.activeElement !== document.body)
                      event.preventDefault();
                  }}
                  onKeyDown={navigateFlyout}
                >
                  <div className="admin-flyout max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-1">
                    <div className="text-muted-foreground px-2 py-1.5 text-xs font-semibold">
                      {first.parent}
                    </div>
                    {items.map(item => (
                      <Link
                        key={item.id}
                        ref={open && item === initial ? initialItem : undefined}
                        role="menuitem"
                        href={item.url}
                        prefetch={false}
                        onClick={() => setFlyout(null)}
                        aria-current={item === active ? 'page' : undefined}
                        className="flex min-h-9 items-center rounded-md px-2.5 py-2 text-sm focus-visible:-outline-offset-2 aria-[current=page]:text-emerald-700 dark:aria-[current=page]:text-emerald-300"
                      >
                        {item.title}
                      </Link>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            );
          }
          const expanded = !collapsed.includes(group);
          return (
            <div key={group} className="mb-1">
              <button
                type="button"
                className="hover:bg-muted flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition-colors"
                aria-expanded={expanded}
                onClick={() =>
                  setCollapsed(old =>
                    expanded ? [...old, group] : old.filter(k => k !== group),
                  )
                }
              >
                <Icon className="size-4 shrink-0" />
                {items[0].parent}
                <ChevronDown
                  className={`ml-auto size-4 motion-safe:transition-transform ${expanded ? '' : '-rotate-90'}`}
                />
              </button>
              <ul hidden={!expanded}>
                {items.map(item => (
                  <li key={item.id}>
                    <Link
                      href={item.url}
                      prefetch={false}
                      aria-current={item === active ? 'page' : undefined}
                      onClick={close}
                      className={`block rounded-lg py-2 pr-2 pl-10 text-sm whitespace-nowrap transition-colors ${item === active ? 'bg-emerald-600/10 font-medium text-emerald-800 dark:text-emerald-300' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                    >
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className={`shrink-0 border-t ${compact ? 'p-3' : 'p-4'}`}>
        <Button
          variant="outline"
          asChild
          className={`w-full ${compact ? 'mx-auto flex size-11 px-0' : 'justify-start gap-2'}`}
        >
          <Link
            href="/"
            target="_blank"
            rel="noopener"
            title={zh ? '返回前台' : 'View store'}
          >
            <Home className="size-4" />
            <span className={compact ? 'sr-only' : ''}>
              {zh ? '返回前台' : 'View store'}
            </span>
          </Link>
        </Button>
      </div>
    </>
  );
}

type AdminLayoutProps = { children: React.ReactNode; role: string };

// 后台控件使用内置中文词典，不受商城已发布语言或访客偏好的限制。
const adminDictionaries = { common, orders, checkout };

export function AdminLayout(props: AdminLayoutProps) {
  const storefront = useContext(StorefrontContext);
  return (
    <StorefrontContext.Provider
      value={{ ...storefront, locale: 'zh-CN', dictionaries: adminDictionaries }}
    >
      <AdminShell {...props} />
    </StorefrontContext.Provider>
  );
}

function AdminShell({ children, role }: AdminLayoutProps) {
  const { data: session } = useSession();
  const { locale } = useI18n();
  const zh = locale === 'zh-CN';
  const path = usePathname() ?? '/';
  const params = useSearchParams();
  const target = localeCode.safeParse(params?.get('target') ?? 'en-US');
  const active = currentEntry(adminEntries(role, locale), `${path}?${params}`);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { busy, refresh, track } = usePageRefresh(`${path}?${params}`);
  const refreshLabel = zh ? '刷新当前页' : 'Refresh page';
  const replacesConfig = [
    '/admin/settings',
    '/admin/home-config',
    '/admin/home-config/banners',
    '/admin/footer-config',
  ].includes(path);
  function handleRefresh() {
    if (
      replacesConfig &&
      !window.confirm(
        zh
          ? '刷新会重新读取配置，未保存的更改可能丢失。是否继续？'
          : 'Refreshing may discard unsaved settings. Continue?',
      )
    )
      return;
    refresh();
  }
  const [fullscreen, setFullscreen] = useState(false);
  const fullscreenLabel = fullscreen
    ? zh
      ? '退出全屏'
      : 'Exit fullscreen'
    : zh
      ? '内容区全屏'
      : 'Fullscreen content';
  useEffect(() => {
    if (!fullscreen) return;
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing)
        return;
      if (
        document.querySelector(
          '[role="dialog"][data-state="open"], [role="alertdialog"], [role="menu"], [role="listbox"]',
        )
      )
        return;
      setFullscreen(false);
    }
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [fullscreen]);
  const toggleLabel = sidebarCollapsed
    ? zh
      ? '展开侧栏'
      : 'Expand sidebar'
    : zh
      ? '折叠侧栏'
      : 'Collapse sidebar';
  const handleLogout = async () => {
    await signOut({
      callbackUrl: typeof window !== 'undefined' ? window.location.origin : '/',
    });
  };

  const handleGoToProfile = () => {
    window.open('/account', '_blank');
  };

  return (
    <div lang={locale} className="bg-muted/60 min-h-screen">
      <aside
        hidden={fullscreen}
        className={`bg-card fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden border-r duration-200 ease-out motion-safe:transition-[width] ${fullscreen ? '' : 'lg:flex'} ${sidebarCollapsed ? 'w-20' : 'w-64'}`}
        id="admin-sidebar"
      >
        <Navigation key={active?.id} role={role} compact={sidebarCollapsed} />
      </aside>
      {/* 主内容区域 */}
      <div
        className={`duration-200 ease-out motion-safe:transition-[padding] ${fullscreen ? '' : sidebarCollapsed ? 'pt-16 lg:pl-20' : 'pt-16 lg:pl-64'}`}
      >
        {/* 顶部导航栏 */}
        <header
          hidden={fullscreen}
          className={`border-border bg-card fixed inset-x-0 top-0 z-40 h-16 border-b shadow-[0_2px_10px_rgba(15,23,42,0.04)] duration-200 ease-out motion-safe:transition-[left] ${sidebarCollapsed ? 'lg:left-20' : 'lg:left-64'}`}
        >
          <div className="grid h-full grid-cols-[5rem_minmax(0,1fr)_5rem] items-center px-2 sm:grid-cols-[6rem_minmax(0,1fr)_6rem] sm:px-5">
            <div className="flex shrink-0 items-center gap-2">
              <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={zh ? '打开导航' : 'Open navigation'}
                    className="lg:hidden"
                  >
                    <Menu className="size-4" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  aria-describedby={undefined}
                  className="flex w-72 flex-col gap-0 p-0"
                >
                  <SheetTitle className="sr-only">
                    {zh ? '后台导航' : 'Admin navigation'}
                  </SheetTitle>
                  <Navigation role={role} close={() => setSidebarOpen(false)} />
                </SheetContent>
              </Sheet>
              <Button
                variant="ghost"
                size="icon"
                aria-label={toggleLabel}
                title={toggleLabel}
                aria-expanded={!sidebarCollapsed}
                aria-controls="admin-sidebar"
                onClick={() => setSidebarCollapsed(value => !value)}
                className="text-muted-foreground hover:text-foreground hidden rounded-lg lg:inline-flex"
              >
                <PanelLeft className="size-5" />
              </Button>
            </div>
            <AdminSearch />
            {/* 右侧：通知和用户菜单 */}
            <div className="flex items-center justify-end gap-1 sm:gap-2">
              {/* 通知中心 */}
              <AdminNotifications key={session?.user?.id} />

              {/* 用户菜单 */}
              {session?.user && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      aria-label={zh ? '用户菜单' : 'User menu'}
                      className="relative size-8 rounded-full p-0"
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarImage
                          src={
                            session.user.image || '/avatars/default-avatar.svg'
                          }
                          alt={session.user.name || 'Admin'}
                        />
                        <AvatarFallback>
                          {session.user.name?.charAt(0) ||
                            session.user.email?.charAt(0) ||
                            'A'}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm leading-none font-medium">
                          {session.user.name}
                        </p>
                        <p className="text-muted-foreground text-xs leading-none">
                          {session.user.email}
                        </p>
                        <p className="text-xs leading-none text-blue-600">
                          {session.user.role === 'SUPER_ADMIN'
                            ? zh
                              ? '超级管理员'
                              : 'Super admin'
                            : zh
                              ? '管理员'
                              : 'Admin'}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleGoToProfile}>
                      <User className="mr-2 h-4 w-4" />
                      <span>{zh ? '个人中心' : 'My account'}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => window.open('/', '_blank', 'noopener')}
                    >
                      <Home className="mr-2 h-4 w-4" />
                      <span>{zh ? '返回前台' : 'View store'}</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleLogout}>
                      <LogOut className="mr-2 h-4 w-4" />
                      <span>{zh ? '退出登录' : 'Sign out'}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </header>

        {/* 页面内容 */}
        <main
          tabIndex={-1}
          className="min-w-0 px-3 pt-3 pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none sm:px-6 sm:pt-4 [&_:focus]:scroll-mt-20 [&_[id]]:scroll-mt-20"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            {active && (
              <nav
                aria-label={zh ? '面包屑' : 'Breadcrumb'}
                className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm"
              >
                <Link className="hover:underline" href="/admin/dashboard">
                  {zh ? '管理后台' : 'Admin'}
                </Link>
                <span>/</span>
                {active.parent}
                <span>/</span>
                <Link
                  className="text-foreground font-medium hover:underline"
                  href={active.url}
                >
                  {active.title}
                </Link>
                {path.startsWith('/admin/orders/') && (
                  <span>{zh ? '/ 订单详情' : '/ Order details'}</span>
                )}
              </nav>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={refreshLabel}
                title={refreshLabel}
                aria-busy={busy}
                disabled={busy}
                onClick={handleRefresh}
                className="text-muted-foreground hover:text-foreground size-11 disabled:opacity-100 sm:size-9"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`size-[18px] ${busy ? 'text-emerald-600 motion-safe:animate-spin dark:text-emerald-400' : ''}`}
                />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={fullscreenLabel}
                title={fullscreenLabel}
                className="text-muted-foreground hover:text-foreground size-11 sm:size-9"
                onClick={() => setFullscreen(value => !value)}
              >
                {fullscreen ? (
                  <Minimize aria-hidden="true" className="size-[18px]" />
                ) : (
                  <Maximize aria-hidden="true" className="size-[18px]" />
                )}
              </Button>
            </div>
          </div>
          <PageRefreshContext.Provider value={track}>
            {params?.get('translate') && target.success && (
              <Workbench
                key={params.toString()}
                id={params.get('translate')!}
                locale={target.data}
              />
            )}
            <div className="contents" inert={busy && replacesConfig}>
              {children}
            </div>
          </PageRefreshContext.Provider>
          <AdminBackToTop label={zh ? '返回顶部' : 'Back to top'} />
        </main>
      </div>
    </div>
  );
}
