'use client';

import { localeCode } from '@/lib/i18n/publication';
import { Workbench } from '@/app/admin/translations/workbench';
import { useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { useI18n } from '@/hooks/use-i18n';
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
import { AdminSearch } from '@/components/admin/admin-search';
import { AdminNotifications } from '@/components/admin/admin-notifications';

function Navigation({ role, close }: { role: string; close?: () => void }) {
  const { locale } = useI18n();
  const zh = locale === 'zh-CN';
  const entries = adminEntries(role, locale);
  const path = usePathname() ?? '/';
  const params = useSearchParams();
  const active = currentEntry(entries, `${path}?${params}`);
  const [collapsed, setCollapsed] = useState<string[]>([]);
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
      <div className="flex h-16 shrink-0 items-center gap-3 border-b px-5">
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
      </div>
      <nav
        className="flex-1 overflow-y-auto px-3 py-3"
        aria-label={zh ? '后台导航' : 'Admin navigation'}
      >
        {Array.from(new Set(entries.map(e => e.group))).map(group => {
          const items = entries.filter(e => e.group === group);
          const Icon = icons[group];
          const expanded = !collapsed.includes(group);
          return (
            <div key={group} className="mb-1">
              <button
                type="button"
                className="hover:bg-muted flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-semibold"
                aria-expanded={expanded}
                onClick={() =>
                  setCollapsed(old =>
                    expanded ? [...old, group] : old.filter(k => k !== group),
                  )
                }
              >
                <Icon className="size-4" />
                {items[0].parent}
                <ChevronDown
                  className={`ml-auto size-4 ${expanded ? '' : '-rotate-90'}`}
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
                      className={`block rounded-md py-2 pr-2 pl-10 text-sm ${item === active ? 'bg-emerald-600/10 font-medium text-emerald-800 dark:text-emerald-300' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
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
      <div className="shrink-0 border-t p-4">
        <Button variant="outline" asChild className="w-full justify-start">
          <Link href="/" target="_blank" rel="noopener">
            <Home className="size-4" />
            {zh ? '返回前台' : 'View store'}
          </Link>
        </Button>
      </div>
    </>
  );
}

export function AdminLayout({
  children,
  role,
}: {
  children: React.ReactNode;
  role: string;
}) {
  const { data: session } = useSession();
  const { locale } = useI18n();
  const zh = locale === 'zh-CN';
  const path = usePathname() ?? '/';
  const params = useSearchParams();
  const target = localeCode.safeParse(params?.get('target') ?? 'en-US');
  const active = currentEntry(adminEntries(role, locale), `${path}?${params}`);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const handleLogout = async () => {
    await signOut({
      callbackUrl: typeof window !== 'undefined' ? window.location.origin : '/',
    });
  };

  const handleGoToProfile = () => {
    window.open('/account', '_blank');
  };

  return (
    <div className="bg-muted/60 min-h-screen">
      <aside className="bg-card fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r lg:flex">
        <Navigation key={active?.id} role={role} />
      </aside>
      {/* 主内容区域 */}
      <div className="lg:pl-64">
        {/* 顶部导航栏 */}
        <header className="border-border bg-card border-b shadow-[0_4px_20px_rgba(15,23,42,0.08)]">
          <div className="flex h-16 shrink-0 items-center justify-between px-6">
            <div className="mr-2 flex min-w-0 flex-1 items-center gap-2">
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
              <AdminSearch />
            </div>
            {/* 右侧：通知和用户菜单 */}
            <div className="flex items-center space-x-2">
              {/* 通知中心 */}
              <AdminNotifications key={session?.user?.id} />

              {/* 用户菜单 */}
              {session?.user && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      className="relative h-8 w-8 rounded-full"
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
        <main className="min-w-0 p-3 sm:p-6">
          {active && (
            <nav
              aria-label={zh ? '面包屑' : 'Breadcrumb'}
              className="text-muted-foreground mb-4 flex flex-wrap gap-2 text-sm"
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
          {params?.get('translate') && target.success && (
            <Workbench
              key={params.toString()}
              id={params.get('translate')!}
              locale={target.data}
            />
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
