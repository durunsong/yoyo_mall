// React 19 兼容性已通过shadcn/ui处理

import { storefrontLocale } from '@/lib/server/storefront-locale';
import { getDictionaries } from '@/lib/server/translations';
import type { Metadata } from 'next';
import './globals.css';
import { RootProviders } from '@/components/providers/root-providers';
import { ConditionalLayout } from '@/components/layout/conditional-layout';

// 使用系统字体栈，避免Google Fonts网络问题
const fontSans = {
  variable: '--font-sans',
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await storefrontLocale();
  const title =
    locale === 'zh-CN' ? 'Yobuy - 跨境电商购物平台' : 'Yobuy - Online Store';
  const description =
    locale === 'zh-CN'
      ? '浏览商品，查看购物车和订单。'
      : 'Browse products, review your cart and track orders.';
  return {
    title: {
      default: title,
      template: '%s | Yobuy',
    },
    description,
    authors: [{ name: 'Yobuy Team' }],
    creator: 'Yobuy',
    // 动态获取应用URL，优先使用环境变量，其次使用 Vercel URL，最后才用 localhost
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.VERCEL_URL && process.env.VERCEL_URL.trim()
          ? `https://${process.env.VERCEL_URL}`
          : 'http://localhost:3000'),
    ),
    openGraph: {
      type: 'website',
      locale: locale.replace('-', '_'),
      url: './',
      title,
      description,
      siteName: 'Yobuy',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    icons: {
      icon: '/icons/web-icon.svg',
      shortcut: '/icons/web-icon.svg',
      apple: '/icons/web-icon.svg',
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await storefrontLocale();
  const dictionaries = await getDictionaries(locale, [
    'account',
    'admin',
    'auth',
    'cart',
    'checkout',
    'common',
    'error',
    'home',
    'layout',
    'navigation',
    'orders',
    'product',
  ]);
  const authEnabled = Boolean(
    process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  );

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className={`${fontSans.variable} font-sans antialiased`}>
        <RootProviders
          authEnabled={authEnabled}
          locale={locale}
          dictionaries={dictionaries}
        >
          <ConditionalLayout>{children}</ConditionalLayout>
        </RootProviders>
      </body>
    </html>
  );
}
