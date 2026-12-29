import type { Locale } from '@/lib/i18n/locale';
export const SUPPORT_HREF = '/support';
export const policySlugs = ['shipping', 'returns', 'privacy', 'terms'] as const;
export type PolicySlug = (typeof policySlugs)[number];
const titles = {
  shipping: ['Shipping', '配送说明'],
  returns: ['Returns and exchanges', '退换货政策'],
  contact: ['Contact us', '联系我们'],
  privacy: ['Privacy policy', '隐私政策'],
  terms: ['Terms of service', '服务条款'],
  support: ['Customer support', '服务保障'],
  help: ['Help center', '帮助中心'],
  about: ['About Yobuy', '关于 Yobuy'],
  careers: ['Careers', '加入我们'],
  news: ['Yobuy news', 'Yobuy 动态'],
  faq: ['FAQ', '常见问题'],
  cookies: ['Cookie policy', 'Cookie 政策'],
  disclaimer: ['Disclaimer', '免责声明'],
};
export type StoreInfoSlug = keyof typeof titles;
export function serviceTitle(slug: StoreInfoSlug, locale: Locale) {
  return titles[slug][locale === 'en-US' ? 0 : 1];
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
