import type { Locale } from './i18n/locale';

function isLocalOrigin(value: string) {
  try {
    const host = new URL(value).hostname;
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

function vercelOrigin() {
  const host =
    process.env.VERCEL_ENV === 'production'
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
      : process.env.VERCEL_URL;
  if (!host) return null;
  return `https://${host.replace(/^https?:\/\//, '')}`;
}

// Use the configured origin, never a request Host header or tracking query.
export function siteOrigin() {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL;
  const deployed = process.env.VERCEL ? vercelOrigin() : null;
  const chosen =
    configured && !(deployed && isLocalOrigin(configured))
      ? configured
      : deployed ||
        configured ||
        (process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : 'http://localhost:3000');
  const url = new URL(chosen);
  if (!['https:', 'http:'].includes(url.protocol))
    throw Error('Invalid storefront origin');
  return url.origin;
}

export function applyAuthUrl() {
  if (!process.env.VERCEL) return;
  const origin = siteOrigin();
  process.env.AUTH_URL = origin;
  process.env.NEXTAUTH_URL = origin;
}

export function authRedirect(url: string, baseUrl: string) {
  const origin = siteOrigin();
  if (url.startsWith('/')) return `${origin}${url}`;
  try {
    const target = new URL(url);
    if (target.origin === origin) return target.href;
    if (
      target.origin === new URL(baseUrl).origin ||
      isLocalOrigin(target.origin) ||
      isLocalOrigin(baseUrl)
    )
      return `${origin}${target.pathname}${target.search}${target.hash}`;
  } catch {
    /* Fall through to the storefront origin. */
  }
  return origin;
}

export function languageLinks(
  locales: Locale[],
  path: (locale: Locale) => string,
) {
  const origin = siteOrigin();
  return Object.fromEntries(
    locales.map(locale => [locale, origin + path(locale)]),
  );
}
