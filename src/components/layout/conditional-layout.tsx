'use client';

import { usePathname } from 'next/navigation';
import { ShadcnHeader } from './shadcn-header';
import { FooterConfigProvider } from '@/hooks/use-footer-config';
import { Footer } from './footer';
import { FloatingToolbar } from './floating-toolbar';
import { CartDrawer } from '@/components/cart/cart-drawer';

interface ConditionalLayoutProps {
  brand?: string;
  introduction?: string;
  children: React.ReactNode;
}

export function ConditionalLayout({ children, brand, introduction }: ConditionalLayoutProps) {
  const pathname = usePathname();
  const currentPath = pathname ?? '/';
  
  // 检查是否是管理后台路径
  const isAdminRoute = currentPath.startsWith('/admin');
  
  // 如果是管理后台路径，直接渲染子组件（不包含前台头部和底部）
  if (isAdminRoute) {
    return <>{children}</>;
  }
  
  // 如果是前台路径，使用完整的前台布局
  return (
    <div className="storefront relative flex min-h-screen flex-col overflow-x-clip">
      <FooterConfigProvider path={currentPath}>
        <ShadcnHeader brand={brand} />
        <main className={currentPath.startsWith('/checkout') ? 'flex-1' : 'flex-1 md:px-12'}>{children}</main>
        <Footer brand={brand} introduction={introduction} />
      </FooterConfigProvider>
      {/* 浮动工具栏 */}
      {!currentPath.startsWith('/checkout') && <FloatingToolbar />}
      <CartDrawer />
    </div>
  );
}
