'use client';

import { useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { usePathname } from 'next/navigation';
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
  X,
  LogOut,
  User,
  Home,
  Layout,
  FileText,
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

interface AdminLayoutProps {
  children: React.ReactNode;
}

// 管理后台导航菜单
const adminNavItems = [
  {
    key: 'dashboard',
    label: '仪表板',
    href: '/admin/dashboard',
    icon: LayoutDashboard,
  },
  {
    key: 'home-config',
    label: '首页配置',
    href: '/admin/home-config',
    icon: Layout,
  },
  {
    key: 'footer-config',
    label: 'Footer配置',
    href: '/admin/footer-config',
    icon: FileText,
  },
  {
    key: 'products',
    label: '商品管理',
    href: '/admin/products',
    icon: Package,
  },
  {
    key: 'orders',
    label: '订单管理',
    href: '/admin/orders',
    icon: ShoppingCart,
  },
  {
    key: 'users',
    label: '用户管理',
    href: '/admin/users',
    icon: Users,
  },
  {
    key: 'analytics',
    label: '数据分析',
    href: '/admin/analytics',
    icon: BarChart3,
  },
  {
    key: 'email',
    label: '邮件管理',
    href: '/admin/email',
    icon: Mail,
  },
  {
    key: 'settings',
    label: '系统设置',
    href: '/admin/settings',
    icon: Settings,
  },
];

export function AdminLayout({ children }: AdminLayoutProps) {
  const { data: session } = useSession();
  const pathname = usePathname();
  const currentPath = pathname ?? '/';
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await signOut({ 
      callbackUrl: typeof window !== 'undefined' ? window.location.origin : '/', 
    });
  };

  const handleBackToFrontend = () => {
    window.open('/', '_blank');
  };

  const handleGoToProfile = () => {
    window.open('/account', '_blank');
  };

  return (
    <div className="min-h-screen bg-muted/60">
      {/* 侧边栏 */}
      <div className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-card shadow-[8px_0_28px_rgba(15,23,42,0.06)] transform transition-transform duration-300 ease-in-out ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full invisible lg:visible'
      } lg:translate-x-0`}>
        {/* 侧边栏头部 */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-6 shadow-sm">
          <div className="flex items-center space-x-2">
            <Image
              src="/icons/web-logo.svg"
              alt="Yobuy"
              width={140}
              height={44}
              className="h-8 w-auto"
            />
            <span className="text-lg font-semibold text-foreground">管理后台</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="关闭导航"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* 导航菜单 */}
        <nav className="flex-1 overflow-y-auto py-6 px-3">
          <ul className="space-y-1">
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentPath === item.href || currentPath.startsWith(`${item.href}/`);

              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                      isActive
                        ? 'bg-emerald-600/10 text-emerald-800 dark:text-emerald-300'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    <Icon className="mr-3 h-4 w-4" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* 侧边栏底部 */}
        <div className="shrink-0 border-t border-border bg-card p-4 shadow-[0_-6px_20px_rgba(15,23,42,0.04)]">
          <Button
            variant="outline"
            onClick={handleBackToFrontend}
            className="w-full justify-start"
          >
            <Home className="mr-2 h-4 w-4" />
            返回前台
          </Button>
        </div>
      </div>

      {/* 主内容区域 */}
      <div className="lg:pl-64">
        {/* 顶部导航栏 */}
        <header className="border-b border-border bg-card shadow-[0_4px_20px_rgba(15,23,42,0.08)]">
          <div className="flex h-16 shrink-0 items-center justify-between px-6">
            {/* 左侧：移动端菜单按钮 */}
            <div className="flex items-center">
              <Button
                variant="ghost"
                size="icon"
                aria-label="打开导航"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </Button>
              
              {/* 搜索框 */}
              <div className="hidden md:block ml-4">
                <AdminSearch />
              </div>
            </div>

            {/* 右侧：通知和用户菜单 */}
            <div className="flex items-center space-x-2">
              {/* 通知中心 */}
              <AdminNotifications key={session?.user?.id} />

              {/* 用户菜单 */}
              {session?.user && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                      <Avatar className="h-8 w-8">
                        <AvatarImage 
                          src={session.user.image || '/avatars/default-avatar.svg'}
                          alt={session.user.name || 'Admin'} 
                        />
                        <AvatarFallback>
                          {session.user.name?.charAt(0) || session.user.email?.charAt(0) || 'A'}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">{session.user.name}</p>
                        <p className="text-xs leading-none text-muted-foreground">
                          {session.user.email}
                        </p>
                        <p className="text-xs leading-none text-blue-600">
                          {session.user.role === 'SUPER_ADMIN' ? '超级管理员' : '管理员'}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleGoToProfile}>
                      <User className="mr-2 h-4 w-4" />
                      <span>个人中心</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleBackToFrontend}>
                      <Home className="mr-2 h-4 w-4" />
                      <span>返回前台</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleLogout}>
                      <LogOut className="mr-2 h-4 w-4" />
                      <span>退出登录</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </header>

        {/* 页面内容 */}
        <main className="min-w-0 p-3 sm:p-6">
          {children}
        </main>
      </div>

      {/* 移动端遮罩层 */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
}
