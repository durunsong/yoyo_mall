import type { Locale } from './i18n/locale';

// Use the configured origin, never a request Host header or tracking query.
export function siteOrigin() {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : 'http://localhost:3000');
  const url = new URL(configured);
  if (!['https:', 'http:'].includes(url.protocol))
    throw Error('Invalid storefront origin');
  return url.origin;
}

export function productUrl(id: string, locale: Locale) {
  return `${siteOrigin()}/products/${encodeURIComponent(id)}?lang=${locale}`;
}
