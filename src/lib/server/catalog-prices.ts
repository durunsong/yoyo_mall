import 'server-only';
import { Prisma } from '@prisma/client';
import { cache } from 'react';
import { prisma } from '@/lib/prisma';
import { requiresHold } from '@/lib/payments/reservations';
import { createConverter } from './rate-policy';
import { priceBooks, type UnitQuote } from './market-prices';
import { storedMarket } from './shopping-preferences';
import type { Market } from './sales-market';

import type { Locale } from '@/lib/i18n/locale';

export type CatalogView = {
  scope: Scope;
  language: { target: Locale; fallback: Locale };
};
export type Scope = {
  market: Market | null;
  currency: string;
  convert: ReturnType<typeof createConverter>;
} | null;
// A recommendation is not a confirmed currency. Never replace an invalid saved choice with base prices.
export const catalogScope = cache(
  async (params?: URLSearchParams): Promise<Scope> => {
    const preview =
      params && (params.has('marketId') || params.has('currency'));
    const saved = preview ? null : await storedMarket();
    if (!saved && !preview) return null;
    const [country, currency, extra] = (saved ?? '').split('.');
    const market = await prisma.marketConfig.findUnique({
      where: preview
        ? { id: params.get('marketId') ?? '' }
        : { countryCode: country },
      include: { shippingZones: true },
    });
    return {
      market,
      convert: createConverter(prisma),
      currency: preview
        ? (params.get('currency') ?? '')
        : extra === undefined
          ? (currency ?? '')
          : '',
    };
  },
);
const unit = {
  id: true,
  sku: true,
  price: true,
  comparePrice: true,
  inventory: { select: { quantity: true, reservedQuantity: true } },
} as const;
export const priceFields = {
  ...unit,
  currency: true,
  trackInventory: true,
  allowOutOfStock: true,
  categoryId: true,
  category: { select: { id: true, slug: true, name: true } },
  variants: { where: { isActive: true }, select: unit },
  _count: { select: { variants: true } },
} satisfies Prisma.ProductSelect;
type Row = Prisma.ProductGetPayload<{ select: typeof priceFields }>;
type Book = Record<string, UnitQuote>;
export type Projected<T> = T & {
  priceUnavailable?: boolean;
  marketPrices?: Book;
  marketKey?: string;
  marketStock?: boolean;
};
export function project<T extends Row>(
  row: T,
  scope: Scope,
  book?: Book,
): Projected<T> {
  if (!scope) return row;
  const { currency, market } = scope;
  const stocked = (v: Pick<Row, 'inventory'>) =>
    !requiresHold(row) ||
    !!(v.inventory && v.inventory.quantity > v.inventory.reservedQuantity);
  const amounts = (q: UnitQuote | undefined) =>
    q?.sellable
      ? {
          price: new Prisma.Decimal(q.amount),
          comparePrice: q.compareAmount
            ? new Prisma.Decimal(q.compareAmount)
            : null,
        }
      : null;
  const variants = row.variants.flatMap(v => {
    const prices = amounts(book?.[`variant:${v.id}`]);
    return prices ? [{ ...v, ...prices }] : [];
  });
  // Cards use the cheapest available SKU, never the parent override for a family.
  const active = variants.filter(stocked);
  const cheapest = (active.length ? active : variants).reduce<
    (typeof variants)[number] | undefined
  >((best, v) => (!best || v.price.lt(best.price) ? v : best), undefined);
  const family = row._count.variants > 0;
  const selected = family ? cheapest : amounts(book?.[`product:${row.id}`]);
  return {
    ...row,
    variants,
    currency,
    marketPrices: book,
    marketKey: `${market?.id}:${market?.salesRevision}:${currency}`,
    price: selected?.price ?? new Prisma.Decimal(0),
    comparePrice: selected?.comparePrice ?? null,
    priceUnavailable: !selected,
    marketStock: !!selected && (family ? active.length > 0 : stocked(row)),
  };
}
export async function projectRows<T extends Row>(
  rows: T[],
  scope: Scope,
): Promise<Projected<T>[]> {
  if (!scope || !rows.length) return rows;
  const { books } = await priceBooks(
    prisma,
    scope.market,
    scope.currency,
    rows,
    scope.convert,
  );
  return rows.map(row => project(row, scope, books.get(row.id)));
}
// Only fetch price, availability and ranking inputs before paging; hydrate cards for the selected page only.
export async function rankedRows(
  scope: NonNullable<Scope>,
  where: Prisma.ProductWhereInput,
  orderBy?: Prisma.ProductOrderByWithRelationInput[],
) {
  type Rank = Pick<
    Projected<Row>,
    | 'id'
    | 'categoryId'
    | 'price'
    | 'comparePrice'
    | 'marketPrices'
    | 'marketStock'
  >;
  const result: Rank[] = [];
  let after: string | undefined;
  for (;;) {
    const batch: Row[] = await prisma.product.findMany({
      select: priceFields,
      where,
      orderBy: orderBy ?? [{ id: 'asc' }],
      take: 500,
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
    });
    for (const row of await projectRows(batch, scope)) {
      if (row.priceUnavailable) continue;
      const { id, categoryId, price, comparePrice, marketPrices, marketStock } =
        row;
      result.push({
        id,
        categoryId,
        price,
        comparePrice,
        marketPrices,
        marketStock,
      });
    }
    if (batch.length < 500) return result;
    after = batch[batch.length - 1].id;
  }
}
