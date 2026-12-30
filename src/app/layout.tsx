import { campaignCopies } from '@/lib/server/campaign';
import { shoppingPreferences } from '@/lib/server/shopping-preferences';
import { PromptProvider } from '@/components/products/search-prompts';
import { storefrontPrompts } from '@/lib/server/search-prompts';
import { emptyPrompts, presentPrompts } from '@/lib/products/prompts';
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
  const title =
    locale === 'zh-CN' ? 'Yobuy - 跨境电商购物平台' : 'Yobuy - Online Store';
  const { descriptions } = await storefrontSettings();
  const description = descriptions
    ? descriptions[locale]
    : locale === 'zh-CN'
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
    metadataBase: new URL(siteOrigin()),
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
  const [copy, dictionaries, prompts, preferences] = await Promise.all([
    campaignCopies(['brand'], locale),
    getDictionaries(locale, namespaces),
    storefrontPrompts().catch(() => emptyPrompts),
    shoppingPreferences().catch(() => undefined),
  ]);
  const authEnabled = Boolean(
    process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  );

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <RootProviders
          preferences={preferences}
          authEnabled={authEnabled}
          locale={locale}
          available={(await storefrontSettings()).availableLanguages}
          dictionaries={dictionaries}
        >
          <PromptProvider value={presentPrompts(prompts, locale)}>
            <ConditionalLayout introduction={copy.get('brand')?.description}>{children}</ConditionalLayout>
          </PromptProvider>
        </RootProviders>
      </body>
    </html>
  );
}
