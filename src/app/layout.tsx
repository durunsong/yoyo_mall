import { siteOrigin } from '@/lib/site-url';
// React 19 兼容性已通过shadcn/ui处理

import {
  storefrontLocale,
  storefrontSettings,
} from '@/lib/server/storefront-locale';
import { getDictionaries, namespaces } from '@/lib/server/translations';
import type { Metadata } from 'next';
import './globals.css';
import { RootProviders } from '@/components/providers/root-providers';
import { ConditionalLayout } from '@/components/layout/conditional-layout';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await storefrontLocale();
  const { descriptions, names, siteName } = await storefrontSettings();
  const brand = names?.[locale] || siteName;
  const title = `${brand} - ${locale === 'zh-CN' ? '跨境电商购物平台' : 'Online Store'}`;
  const description = descriptions
    ? descriptions[locale]
    : locale === 'zh-CN'
      ? '浏览商品，查看购物车和订单。'
      : 'Browse products, review your cart and track orders.';
  return {
    title: {
      default: title,
      template: `%s | ${brand}`,
    },
    description,
    authors: [{ name: 'Yobuy Team' }],
    creator: 'Yobuy',
    metadataBase: new URL(siteOrigin()),
    openGraph: {
      type: 'website',
      locale: locale.replace('-', '_'),
      url: './',
      title,
      description,
      siteName: brand,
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
  const settings = await storefrontSettings();
  const dictionaries = await getDictionaries(locale, namespaces);
  const authEnabled = Boolean(
    process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  );

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <RootProviders
          authEnabled={authEnabled}
          locale={locale}
          available={(await storefrontSettings()).availableLanguages}
          dictionaries={dictionaries}
        >
          <ConditionalLayout brand={settings.names?.[locale] || settings.siteName}>{children}</ConditionalLayout>
        </RootProviders>
      </body>
    </html>
  );
}
