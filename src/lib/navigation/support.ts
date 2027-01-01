import type { Locale } from '@/lib/i18n/locale';
export const SUPPORT_HREF = '/support';
export const policySlugs = ['shipping', 'returns', 'privacy', 'terms'] as const;
export type PolicySlug = (typeof policySlugs)[number];
const titles = {
  shipping: ['Shipping', '配送说明', '配送について'],
  returns: ['Returns and exchanges', '退换货政策', '返品・交換'],
  contact: ['Contact us', '联系我们', 'お問い合わせ'],
  privacy: ['Privacy policy', '隐私政策', 'プライバシーポリシー'],
  terms: ['Terms of service', '服务条款', '利用規約'],
  support: ['Customer support', '服务保障', 'カスタマーサポート'],
  help: ['Help center', '帮助中心', 'ヘルプセンター'],
  about: ['About Yobuy', '关于 Yobuy', 'Yobuyについて'],
  careers: ['Careers', '加入我们', '採用情報'],
  news: ['Yobuy news', 'Yobuy 动态', 'Yobuyニュース'],
  faq: ['FAQ', '常见问题', 'よくある質問'],
  cookies: ['Cookie policy', 'Cookie 政策', 'Cookieポリシー'],
  disclaimer: ['Disclaimer', '免责声明', '免責事項'],
};
export type StoreInfoSlug = keyof typeof titles;
export function serviceTitle(slug: StoreInfoSlug, locale: Locale) {
  return titles[slug][locale === 'zh-CN' ? 1 : locale === 'ja-JP' ? 2 : 0];
}
export function serviceLinks(locale: Locale) {
  return (['shipping', 'returns', 'contact', 'privacy', 'terms'] as const).map(
    slug => ({ href: `/${slug}`, name: serviceTitle(slug, locale) }),
  );
}
export function optionalInfo(href: string) {
  return /^\/(?:about|careers|news|faq|cookies|disclaimer)\/?(?:[?#]|$)/.test(
    href,
  );
}

export const topics = {
  shipping: ['配送范围', '费用', '时效'],
  returns: ['退换条件', '退换步骤'],
  privacy: ['隐私说明'],
  terms: ['服务条款'],
  help: ['帮助正文'],
  faq: ['常见问题正文'],
} as const;
export const editableTopics = [...policySlugs, 'help', 'faq'] as const;
export function footerDestination(value: unknown) {
  if (typeof value !== 'string' || /[\s\\\u0000-\u001f]/.test(value))
    return false;
  if (/^https:\/\/[^/]/.test(value)) return URL.canParse(value);
  if (!/^\/(?!\/)/.test(value)) return false;
  const path = value.split(/[?#]/)[0].replace(/\/$/, '');
  return [
    '',
    'products',
    'categories',
    'deals',
    'cart',
    'account/wishlist',
    'account/addresses',
    'account/profile',
    'account/notifications',
    'account',
    'account/orders',
    'account/settings',
    'support',
    'help',
    'faq',
    'contact',
    ...policySlugs,
  ].some(slug => path === (slug ? '/' + slug : ''));
}
type OldLink = {
  href: string;
  name: string;
  nameEn?: string | null;
  nameZh?: string | null;
};
export function footerTitle(
  section: { title: string; titleEn?: string | null; titleZh?: string | null },
  locale: Locale,
) {
  return (
    (locale === 'zh-CN'
      ? section.titleZh
      : locale === 'en-US'
        ? section.titleEn
        : section.title
    )?.trim() || section.title
  );
}
export function footerName(link: OldLink, locale: Locale) {
  return (
    (locale === 'en-US'
      ? link.nameEn
      : locale === 'zh-CN'
        ? link.nameZh
        : link.name
    )?.trim() || link.name
  );
}
export function serviceNavigation(
  locale: Locale,
  data?: {
    sections?: { links: OldLink[] }[];
    policies?: Partial<
      Record<Locale, Partial<Record<StoreInfoSlug, string[]>>>
    >;
  } | null,
) {
  const links = data?.sections?.flatMap(section => section.links) ?? [];
  function label(href: string, fallback: string) {
    const match = links.find(link => link.href === href);
    if (!match) return fallback;
    if (locale !== 'zh-CN' && locale !== 'en-US') return fallback;
    return footerName(match, locale);
  }
  const title = (slug: StoreInfoSlug) =>
    label('/' + slug, serviceTitle(slug, locale));
  const slugs: StoreInfoSlug[] = [
    'support',
    'help',
    'shipping',
    'returns',
    'contact',
    'privacy',
    'terms',
  ];
  if (data?.policies?.[locale]?.faq?.length) slugs.push('faq');
  return {
    title,
    label,
    items: slugs.map(slug => ({ href: '/' + slug, name: title(slug) })),
  };
}
export function footerPagesWithoutServices<T extends { href: string }>(
  pages: T[],
) {
  return pages.filter(
    page =>
      !/^\/pages\/(shipping|returns|contact|privacy|terms|support|help)\/?$/.test(
        page.href,
      ),
  );
}
