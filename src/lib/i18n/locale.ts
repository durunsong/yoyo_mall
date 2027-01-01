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
export function switchTarget(
  path: string,
  query: string,
  next: Locale,
  available: readonly Locale[] = packagedLocales,
) {
  const prefix = path.split('/')[1];
  const localized = isLocale(prefix, available);
  const bare = localized ? path.slice(prefix.length + 1) : path;
  if (bare === '/' || (localized && !bare)) return `/${next}${query}`;
  const params = new URLSearchParams(query);
  if (
    /^\/(products|categories|pages|deals)(?:\/|$)/.test(bare) &&
    (localized || params.has('lang'))
  ) {
    params.delete('lang');
    return `/${next}${bare}` + (params.toString() ? `?${params}` : '');
  }
  return path + query;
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

const storefrontPath =
  /^\/(products|categories|pages|deals|help|support|shipping|returns|contact|privacy|terms|faq)(?:[/?#]|$)/;

// Strip prefixes only on routable public pages, never on private or external URLs.
export function canonicalStoreLink(href: string) {
  const match = /^\/(?:[a-z]{2,3}-[A-Z]{2}|zh|en|ja)(?=\/|[?#]|$)/.exec(href);
  if (!match) return href;
  const bare = href.slice(match[0].length);
  if (!bare || /^[?#]/.test(bare)) return '/' + bare;
  return bare === '/' || storefrontPath.test(bare) ? bare : href;
}

export function localLink(locale: Locale, href: string) {
  const path = canonicalStoreLink(href);
  if (/^\/(?:[?#]|$)/.test(path)) return `/${locale}${path.slice(1)}`;
  return storefrontPath.test(path) ? `/${locale}${path}` : href;
}
