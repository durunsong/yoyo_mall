import { regionSchema } from '@/lib/regional';
import { SUPPORTED_CURRENCIES } from '@/lib/payments/stripe-transition';
import { z } from 'zod';
import type { Market } from './sales-market';
export const key = z.string().trim().min(1).max(255);
export const currency = key.refine(c => Object.hasOwn(SUPPORTED_CURRENCIES, c));
const unique = (keys: string[]) => keys.length === new Set(keys).size;
export const options = z
  .object({
    region: regionSchema.optional(),
    preferred: currency,
    currencies: z.array(currency).min(1).max(5).refine(unique),
    languages: z.array(key).min(1).max(100).refine(unique),
    restrictedProducts: z.array(key).max(1000).refine(unique),
    restrictedCategories: z.array(key).max(1000).refine(unique),
  })
  .strict()
  .refine(
    o =>
      o.currencies.includes(o.preferred) &&
      (!o.region || o.languages.includes(o.region.language)),
  );
export function changes(o: z.infer<typeof options>) {
  return {
    salesEnabled: true,
    regionalRules: o.region ?? null,
    tradeCurrency: o.preferred,
    allowedCurrencies: o.currencies,
    languages: o.languages,
    restrictedProducts: o.restrictedProducts,
    restrictedCategories: o.restrictedCategories,
  };
}

// Price preparation must be possible before opening to consumers. An active
// market retains its live book, never the next draft's restrictions.
export function pricingMarket(m: Market): Market {
  if (m.salesEnabled) return m;
  const draft = options.safeParse(m.salesDraft);
  return draft.success
    ? { ...m, ...changes(draft.data) }
    : { ...m, salesEnabled: true };
}
