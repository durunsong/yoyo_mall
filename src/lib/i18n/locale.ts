export type Locale = 'zh-CN' | 'en-US';
export function isLocale(value: unknown): value is Locale {
  return value === 'zh-CN' || value === 'en-US';
}
export function resolveLocale(
  route?: string,
  choice?: string,
  fallback?: string,
  available: readonly Locale[] = ['en-US', 'zh-CN'],
): Locale {
  for (const candidate of [route, choice, fallback]) {
    if (isLocale(candidate) && available.includes(candidate)) return candidate;
  }
  return available.includes('en-US') ? 'en-US' : (available[0] ?? 'en-US');
}
export function switchTarget(path: string, query: string, next: Locale) {
  if (path.startsWith('/products/')) {
    const params = new URLSearchParams(query);
    if (params.has('lang')) {
      params.set('lang', next);
      return `${path}?${params}`;
    }
  }
  return (path === '/' || isLocale(path.slice(1)) ? `/${next}` : path) + query;
}
