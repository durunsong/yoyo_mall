import { catalogPath, type Locale } from '@/lib/i18n/locale';
import { siteOrigin, languageLinks } from '@/lib/site-url';
/**
 * SEO 元数据组件
 * 用于设置页面的 SEO 信息
 */

import { Metadata } from 'next';

interface SEOMetadataProps {
  title: string;
  description: string;
  keywords?: string[];
  ogImage?: string;
  canonicalUrl?: string;
  noindex?: boolean;
}

/**
 * 生成页面元数据
 */
export function generateSEOMetadata({
  title,
  description,
  keywords = [],
  ogImage,
  canonicalUrl,
  noindex = false,
}: SEOMetadataProps): Metadata {
  const siteName = 'Yobuy';
  const baseUrl = siteOrigin();

  const fullTitle = title.includes(siteName) ? title : `${title} - ${siteName}`;
  const url = canonicalUrl || baseUrl;
  const imageUrl = ogImage ? new URL(ogImage, baseUrl).href : undefined;

  return {
    title: fullTitle,
    description,
    keywords: keywords.join(', '),

    // Open Graph
    openGraph: {
      title: fullTitle,
      description,
      url,
      siteName,
      images: imageUrl ? [{ url: imageUrl, alt: title }] : [],
      locale: 'zh_CN',
      type: 'website',
    },

    // Twitter Card
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: imageUrl ? [imageUrl] : [],
      creator: '@yoyomall',
    },

    // Robots
    robots: {
      index: !noindex,
      follow: !noindex,
      googleBot: {
        index: !noindex,
        follow: !noindex,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },

    // Canonical URL
    alternates: {
      canonical: url,
    },

    // Verification
    verification: {
      google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION,
      yandex: process.env.NEXT_PUBLIC_YANDEX_VERIFICATION,
    },

    // 其他元数据
    applicationName: siteName,
    authors: [{ name: 'Yobuy Team' }],
    generator: 'Next.js',
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
  };
}

/**
 * 商品 SEO 元数据
 */
export function localizedSEO(input: {
  title: string;
  description: string;
  image?: string;
  locale: Locale;
  locales: Locale[];
  path: (locale: Locale) => string;
  noindex?: boolean;
}): Metadata {
  const { title, description, image, locale, locales, path } = input;
  const languages = languageLinks(locales, path);
  const canonical = languages[locale] ?? Object.values(languages)[0];
  const hidden = input.noindex || !languages[locale];
  const images = image
    ? [{ url: new URL(image, siteOrigin()).href, alt: title }]
    : [];
  return {
    title,
    description,
    alternates: { canonical, languages },
    openGraph: {
      title,
      description,
      images,
      url: canonical,
      type: 'website',
      locale: locale.replace('-', '_'),
    },
    twitter: { card: 'summary_large_image', title, description, images },
    robots: { index: !hidden, follow: !hidden },
  };
}

export function generateProductSEO(product: {
  metaTitle?: string | null;
  metaDesc?: string | null;
  id: string;
  slug?: string;
  locales: Locale[];
  marketKey?: string;
  noindex?: boolean;
  name: string;
  description: string;
  price: number | null;
  currency: string;
  images: string[];
  locale: Locale;
  inStock: boolean;
}): Metadata {
  const { locale, locales, name, currency } = product;
  const hidden =
    !!product.marketKey || product.noindex || !locales.includes(locale);
  const price = hidden ? null : product.price;
  const title =
    product.metaTitle ||
    (locale === 'zh-CN'
      ? `${name} · 商品详情`
      : locale === 'ja-JP'
        ? `${name} · 商品詳細`
        : `${name} · Product details`);
  const base = localizedSEO({
    title,
    locale,
    locales,
    noindex: hidden,
    path: lang => catalogPath(lang, 'products', product),
    image: product.images[0],
    description:
      product.metaDesc ||
      product.description ||
      (price === null ? title : `${title} · ${currency} ${price}`),
  });
  return {
    ...base,
    other:
      price === null
        ? {}
        : {
            'product:price:amount': price.toString(),
            'product:price:currency': currency,
            'product:availability': product.inStock
              ? 'in stock'
              : 'out of stock',
          },
  };
}

/**
 * 文章/博客 SEO 元数据
 */
export function generateArticleSEO(article: {
  title: string;
  description: string;
  author: string;
  publishedTime: string;
  modifiedTime?: string;
  tags?: string[];
  coverImage?: string;
}): Metadata {
  const baseMetadata = generateSEOMetadata({
    title: article.title,
    description: article.description,
    keywords: article.tags,
    ogImage: article.coverImage,
  });

  return {
    ...baseMetadata,
    openGraph: {
      ...baseMetadata.openGraph,
      type: 'article',
      publishedTime: article.publishedTime,
      modifiedTime: article.modifiedTime,
      authors: [article.author],
      tags: article.tags,
    },
  };
}

/**
 * 默认 SEO 配置
 */
export const defaultSEOConfig = {
  title: 'Yobuy - 跨境电商独立站',
  description:
    '专业的跨境电商平台，提供优质商品和完善的购物体验。支持多语言、多币种、多种支付方式。',
  keywords: ['跨境电商', '在线购物', '独立站', '电商平台', '国际购物', 'Yobuy'],
};
