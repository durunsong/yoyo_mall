export type Locale = string;
export const packagedLocales = ['zh-CN', 'en-US'] as const;
// Syntax alone is never authority to select a storefront locale.
export type PackagedLocale = (typeof packagedLocales)[number];
export function isLocale(value: unknown): value is PackagedLocale;
export function isLocale(
  value: unknown,
  available: readonly Locale[] | undefined,
): value is Locale;
export function isLocale(
  value: unknown,
  available: readonly Locale[] = packagedLocales,
): value is Locale {
  return typeof value === 'string' && available.includes(value);
}
// Existing two-language templates must not write an unknown locale into a Chinese field.
export function packagedLocale(value: Locale): PackagedLocale {
  return isLocale(value) ? value : 'en-US';
}
export function resolveLocale(
  route?: string,
  choice?: string,
  fallback?: string,
  available: readonly Locale[] = ['en-US', 'zh-CN'],
): Locale {
  for (const candidate of [route, choice, fallback]) {
    if (isLocale(candidate, available)) return candidate;
  }
  return available.includes('en-US') ? 'en-US' : (available[0] ?? 'en-US');
}
export function switchTarget(path: string, query: string, next: Locale) {
  if (
    /^\/(en-US|zh-CN)\/(products|categories|pages|deals)(?:\/|$)/.test(path) ||
    (/^\/(products|categories|pages)(?:\/|$)/.test(path) &&
      new URLSearchParams(query).has('lang'))
  ) {
    const params = new URLSearchParams(query);
    params.delete('lang');
    const target = path.endsWith('/deals')
      ? `/${next}/deals`
      : localLink(next, path.replace(/^\/(en-US|zh-CN)\//, '/'));
    return params.toString() ? `${target}?${params}` : target;
  }
  return (path === '/' || isLocale(path.slice(1)) ? `/${next}` : path) + query;
}

export function catalogPath(
  locale: Locale,
  kind: 'products' | 'categories',
  resource?: { id: string; slug?: string | null },
) {
  const segment =
    resource &&
    (resource.slug && !/^(?:\.{1,2})$|[/\\\u0000-\u001f]/.test(resource.slug)
      ? resource.slug
      : resource.id);
  return (
    `/${locale}/${kind}` + (segment ? `/${encodeURIComponent(segment)}` : '')
  );
}

export function localLink(locale: Locale, href: string) {
  if (href === '/') return `/${locale}`;
  return /^\/(products|categories|pages)(?:[/?#]|$)/.test(href)
    ? `/${locale}${href}`
    : href;
}
