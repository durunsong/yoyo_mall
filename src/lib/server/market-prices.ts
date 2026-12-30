import { Prisma, type MarketPrice } from '@prisma/client';
import { z } from 'zod';
import {
  isCheckoutAmount,
  paymentPrecision,
  SUPPORTED_CURRENCIES,
} from '@/lib/payments/stripe-transition';
import { createConverter } from './rate-policy';
import { eligibleCurrency, type Market } from './sales-market';

const id = z.string().min(1).max(255);
const money = z
  .string()
  .regex(/^\d{1,8}(?:\.\d{1,2})?$/)
  .nullable();
export const priceEdit = z
  .object({
    marketId: id,
    productId: id,
    unit: id,
    currency: z.string().refine(c => Object.hasOwn(SUPPORTED_CURRENCIES, c)),
    revision: z.number().int().min(0).max(2147483646),
    enabled: z.boolean(),
    price: money,
    comparePrice: money,
  })
  .strict()
  .refine(({ currency, price, comparePrice }) => {
    const valid = (value: string) =>
      Number(value) > 0 &&
      isCheckoutAmount(Number(value), currency) &&
      (paymentPrecision(currency) !== 0 || !value.includes('.'));
    return price === null
      ? comparePrice === null
      : valid(price) &&
          (comparePrice === null ||
            (valid(comparePrice) && Number(comparePrice) > Number(price)));
  });

type Unit = {
  id: string;
  sku: string;
  price: Prisma.Decimal;
  comparePrice: Prisma.Decimal | null;
};
type Item = Unit & {
  currency: string;
  categoryId: string;
  category: { slug: string; name: string };
  variants?: Unit[];
};
export function units(product: Item) {
  return [
    { unit: `product:${product.id}`, item: product },
    ...(product.variants ?? []).map(item => ({
      unit: `variant:${item.id}`,
      item,
    })),
  ];
}
export function restricted(market: Market, product: Item) {
  return (
    market.restrictedProducts.includes(product.id) ||
    [product.categoryId, product.category.slug, product.category.name].some(v =>
      market.restrictedCategories.includes(v),
    )
  );
}
const denied = (currency: string, reason: string) =>
  ({ sellable: false, currency, reason }) as const;
async function resolve(
  convert: ReturnType<typeof createConverter>,
  base: string,
  currency: string,
  item: Unit,
  rule?: MarketPrice,
) {
  if (rule && !rule.enabled) return denied(currency, 'NOT_FOR_SALE');
  const revision = rule?.revision ?? 0;
  if (rule?.price) {
    const { price, comparePrice } = rule;
    if (
      !price.gt(0) ||
      !isCheckoutAmount(price.toNumber(), currency) ||
      (comparePrice &&
        (!comparePrice.gt(price) ||
          !isCheckoutAmount(comparePrice.toNumber(), currency)))
    )
      return denied(currency, 'INVALID_AMOUNT');
    const scale = paymentPrecision(currency);
    return {
      sellable: true,
      currency,
      source: 'override',
      revision,
      versionId: null,
      amount: price.toFixed(scale),
      compareAmount: comparePrice?.toFixed(scale) ?? null,
    } as const;
  }
  const result = await convert(item.price.toFixed(), base, currency);
  if (result.error) return denied(currency, result.error);
  const compare = item.comparePrice?.gt(item.price)
    ? await convert(item.comparePrice.toFixed(), base, currency)
    : null;
  return {
    sellable: true,
    currency,
    source: result.direction === 'identity' ? 'base' : 'exchange',
    revision,
    versionId: result.versionId,
    amount: result.amount,
    compareAmount:
      compare &&
      'amount' in compare &&
      compare.amount &&
      Number(compare.amount) > Number(result.amount)
        ? compare.amount
        : null,
  } as const;
}
export type UnitQuote = Awaited<ReturnType<typeof resolve>>;
export async function priceBooks(
  db: Prisma.TransactionClient,
  market: Market | null,
  currency: string,
  products: Item[],
) {
  const active = market && eligibleCurrency(market, currency);
  const rules = active
    ? await db.marketPrice.findMany({
        where: {
          marketId: market.id,
          currency,
          unit: { in: products.flatMap(p => units(p).map(v => v.unit)) },
        },
      })
    : [];
  const byUnit = new Map(rules.map(row => [row.unit, row]));
  const convert = createConverter(db);
  const books = new Map<string, Record<string, UnitQuote>>();
  for (const product of products) {
    const reason = !active
      ? 'INVALID_CURRENCY'
      : restricted(market, product)
        ? 'NOT_FOR_SALE'
        : null;
    const book: Record<string, UnitQuote> = {};
    for (const { unit, item } of units(product))
      book[unit] = reason
        ? denied(currency, reason)
        : await resolve(
            convert,
            product.currency,
            currency,
            item,
            byUnit.get(unit),
          );
    books.set(product.id, book);
  }
  return { books, byUnit };
}

export async function requestPrices(
  db: Prisma.TransactionClient,
  params: URLSearchParams,
  products: Item[],
) {
  if (!params.has('marketId') && !params.has('currency')) return;
  const market = await db.marketConfig.findUnique({
    where: { id: params.get('marketId') ?? '' },
    include: { shippingZones: true },
  });
  return (await priceBooks(db, market, params.get('currency') ?? '', products))
    .books;
}
