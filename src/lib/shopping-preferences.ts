import type { Locale } from './i18n/locale';

export type MarketOption = {
  country: string;
  name: string;
  preferred: string;
  currencies: string[];
  revision: number;
  languages?: string[];
  defaultLanguage?: string;
  format?: string;
};
export function preferenceKeys(owner: string | null) {
  const suffix = owner ? `-${encodeURIComponent(owner)}` : '';
  return { locale: `locale${suffix}`, market: `shopping${suffix}` };
}
export function browserLanguage(
  header: string | null,
  available: readonly Locale[] = ['en-US', 'zh-CN'],
) {
  const choices = (header ?? '')
    .split(',')
    .map(entry => {
      const [tag, weight] = entry
        .trim()
        .toLowerCase()
        .split(/\s*;\s*/);
      const q = weight === undefined ? 1 : Number(weight.replace(/^q=/, ''));
      return { tag, language: tag.split('-')[0], q };
    })
    .filter(c => c.q > 0 && c.q <= 1)
    .sort((a, b) => b.q - a.q);
  for (const { tag, language } of choices) {
    const match = available.find(locale => locale.toLowerCase() === tag) ?? available.find(locale => locale.split('-')[0] === language);
    if (match) return match;
  }
}
export function chooseMarket(
  markets: MarketOption[],
  fallback: string,
  previous?: string,
) {
  if (previous) {
    const [country, currency, extra] = previous.split('.');
    if (
      extra === undefined &&
      markets.some(
        m => m.country === country && m.currencies.includes(currency),
      )
    )
      return { country, currency, confirmed: true, invalid: false };
    return { country: '', currency: '', confirmed: false, invalid: true };
  }
  const recommended = markets.find(m => m.country === fallback) ?? markets[0];
  return {
    country: recommended?.country ?? '',
    currency: recommended?.preferred ?? '',
    confirmed: false,
    invalid: false,
  };
}
export type ShoppingPreferences = ReturnType<typeof chooseMarket> & {
  owner: string | null;
  markets: MarketOption[];
  previous: string;
};

export function resetPriceFilters(
  { pathname, search }: Pick<Location, 'pathname' | 'search'>,
  previous: string,
  currency?: string,
) {
  if (
    !currency ||
    !/^\/(?:(?:[a-z]{2,3}(?:-[A-Z]{2})?)\/)?(?:products|categories\/[^/]+)$/.test(
      pathname,
    ) ||
    previous.split('.')[1] === currency
  )
    return search;
  const params = new URLSearchParams(search);
  if (!params.has('minPrice') && !params.has('maxPrice')) return search;
  for (const key of ['minPrice', 'maxPrice', 'page']) params.delete(key);
  const remaining = params.toString();
  return remaining ? `?${remaining}` : '';
}
