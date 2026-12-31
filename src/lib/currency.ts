const currencySymbolMap: Record<string, string> = {
  CNY: '¥',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  KRW: '₩',
  HKD: 'HK$',
  TWD: 'NT$',
  AUD: 'A$',
  CAD: 'C$',
};

export function normalizeCurrency(input?: string) {
  return (input || 'USD').toUpperCase();
}

export function getCurrencySymbol(currency?: string): string {
  const normalized = normalizeCurrency(currency);
  return currencySymbolMap[normalized] || normalized;
}

export function formatCurrency(
  value: number,
  currency?: string,
  options: Intl.NumberFormatOptions = {},
  locale = 'en',
) {
  const normalized = normalizeCurrency(currency);
  if (!/^[A-Z]{3}$/.test(normalized)) return `${normalized} ${value}`;
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: normalized,
    ...(normalized === 'JPY' && !Number.isInteger(value) ? { maximumFractionDigits: 2 } : {}),
    ...options,
  });
  return formatter.format(value);
}

type CurrencyConversionOptions = {
  precision?: number;
  fallback?: number;
};

export function convertCurrency(
  value: number,
  rate?: number | null,
  options: CurrencyConversionOptions = {},
) {
  if (!rate || Number.isNaN(rate)) {
    return options.fallback ?? value;
  }

  const precision = options.precision ?? 2;
  const converted = value * rate;
  return Number(converted.toFixed(precision));
}

export function cartCurrency(items: ReadonlyArray<{ currency?: string }>): string | null {
  const currency = items[0]?.currency?.toUpperCase();
  return currency && items.every(item => item.currency?.toUpperCase() === currency)
    ? currency
    : null;
}

export function formatCatalogPrice(value: number, currency: string, locale: string) {
  const code = normalizeCurrency(currency);
  if (!/^[A-Z]{3}$/.test(code)) return formatCurrency(value, code);
  return new Intl.NumberFormat(locale, {
    style: 'currency', currency: code, currencyDisplay: code === 'USD' ? 'narrowSymbol' : 'code',
    ...(code === 'JPY' && !Number.isInteger(value) ? { maximumFractionDigits: 2 } : {}),
  }).format(value);
}
