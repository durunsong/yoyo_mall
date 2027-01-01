import { headers } from 'next/headers';
import { campaignCopies } from '@/lib/server/campaign';
import { shoppingPreferences } from '@/lib/server/shopping-preferences';
import { PromptProvider } from '@/components/products/search-prompts';
import { storefrontPrompts } from '@/lib/server/search-prompts';
import { emptyPrompts, presentPrompts } from '@/lib/products/prompts';
import { siteOrigin } from '@/lib/site-url';
// React 19 兼容性已通过shadcn/ui处理

import {
  storefrontLocale,
  storefrontSession,
  storefrontSettings,
} from '@/lib/server/storefront-locale';
import {
  dictionarySnapshot,
  storefrontNamespaces,
} from '@/lib/server/translations';
import type { Metadata } from 'next';
import './globals.css';
import { RootProviders } from '@/components/providers/root-providers';
import { ConditionalLayout } from '@/components/layout/conditional-layout';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await storefrontLocale();
  const { descriptions, names, siteName } = await storefrontSettings();
  const privatePage = (await headers()).has('x-private-page');
  const brand = names?.[locale] || siteName;
  const tagline =
    locale === 'zh-CN'
      ? '跨境电商购物平台'
      : locale === 'ja-JP'
        ? 'オンラインストア'
        : 'Online Store';
  const title = `${brand} - ${tagline}`;
  const description =
    descriptions?.[locale] ||
    (locale === 'zh-CN'
      ? '浏览商品，查看购物车和订单。'
      : locale === 'ja-JP'
        ? '商品を探して、カートや注文を確認できます。'
        : 'Browse products, review your cart and track orders.');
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
    robots: privatePage
      ? { index: false, follow: false }
      : {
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
  const [locale, settings, prompts, preferences, session] = await Promise.all([
    storefrontLocale(),
    storefrontSettings(),
    storefrontPrompts().catch(() => emptyPrompts),
    shoppingPreferences().catch(() => undefined),
    storefrontSession().catch(() => null),
  ]);
  const [copy, snapshot] = await Promise.all([
    campaignCopies(['brand'], locale),
    dictionarySnapshot(locale, storefrontNamespaces),
  ]);
  const authEnabled = Boolean(
    process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  );

  return (
    <html
      lang={locale}
      data-language-version={snapshot.version}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <RootProviders
          preferences={preferences}
          authEnabled={authEnabled}
          session={session}
          locale={locale}
          available={settings.availableLanguages}
          languageNames={settings.languageNames}
          dictionaries={snapshot.dictionaries}
        >
          <PromptProvider
            value={presentPrompts(
              prompts,
              locale,
              preferences?.confirmed ? preferences.country : undefined,
            )}
          >
            <ConditionalLayout
              brand={settings.names?.[locale] || settings.siteName}
              introduction={copy.get('brand')?.description}
            >
              {children}
            </ConditionalLayout>
          </PromptProvider>
        </RootProviders>
      </body>
    </html>
  );
}
