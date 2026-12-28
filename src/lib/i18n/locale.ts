export type Locale = 'zh-CN' | 'en-US';
export function isLocale(value: unknown): value is Locale {
  return value === 'zh-CN' || value === 'en-US';
}
export function resolveLocale(
  route?: string,
  choice?: string,
  fallback?: string,
): Locale {
  return [route, choice, fallback].find(isLocale) ?? 'en-US';
}
export function switchTarget(path: string, query: string, next: Locale) {
  return (path === '/' || isLocale(path.slice(1)) ? `/${next}` : path) + query;
}
