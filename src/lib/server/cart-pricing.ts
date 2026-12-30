import { forSale } from '@/lib/server/product-operations';
import { Prisma } from '@prisma/client';
import type { NextRequest } from 'next/server';
import { preferenceKeys } from '@/lib/shopping-preferences';
import { cartCurrency } from '@/lib/currency';
import { priceBooks } from './market-prices';
import { eligibleCurrency } from './sales-market';

export type Line = {
  productId: string;
  variantId?: string | null;
  quantity: number;
};
export function cartSelection(request: NextRequest, owner: string | null) {
  return request.cookies?.get(preferenceKeys(owner).market)?.value ?? '';
}

// Resolve the exact line, not the lowest-priced member of its product family.
export async function cartPrices(
  db: Prisma.TransactionClient,
  items: Line[],
  selection: string,
) {
  const [countryCode, currency = '', extra] = selection.split('.');
  const market =
    selection && extra === undefined
      ? await db.marketConfig.findUnique({
          where: { countryCode },
          include: { shippingZones: true },
        })
      : null;
  const unit = {
    id: true,
    sku: true,
    name: true,
    price: true,
    comparePrice: true,
  };
  const products = await db.product.findMany({
    where: { id: { in: items.map(i => i.productId) }, ...forSale(market?.countryCode) },
    select: {
      ...unit,
      currency: true,
      categoryId: true,
      category: { select: { slug: true, name: true } },
      variants: { where: { isActive: true }, select: unit },
      _count: { select: { variants: true } },
    },
  });
  const byId = new Map(products.map(p => [p.id, p]));
  const prices = selection
    ? await priceBooks(db, market, currency, products)
    : null;
  const lines = items.map(({ productId, variantId, quantity }) => {
    const product = byId.get(productId);
    const sku = variantId
      ? product?.variants.find(v => v.id === variantId)
      : product?._count.variants
        ? null
        : product;
    const key = variantId ? `variant:${variantId}` : `product:${productId}`;
    const quote = prices?.books.get(productId)?.[key];
    const price = !sku
      ? null
      : !selection
        ? sku.price
        : quote?.sellable
          ? new Prisma.Decimal(quote.amount)
          : null;
    return {
      productId,
      variantId,
      quantity,
      sku: sku?.sku,
      name: sku?.name,
      price: price?.toNumber() ?? null,
      lineTotal: price?.mul(quantity).toNumber() ?? null,
      currency: price ? (selection ? currency : product?.currency) : undefined,
      unavailable: price
        ? undefined
        : quote && !quote.sellable
          ? quote.reason
          : 'NOT_FOR_SALE',
      version: quote?.sellable
        ? [quote.source, quote.versionId, quote.revision]
        : null,
    };
  });
  const code = cartCurrency(lines);
  const subtotal = !lines.length
    ? 0
    : code
      ? lines
          .reduce(
            (total, line) => total.add(line.lineTotal!),
            new Prisma.Decimal(0),
          )
          .toNumber()
      : null;
  return {
    lines,
    currency: code,
    originalCurrency: products.every(
      product => product.currency.toUpperCase() === code,
    ),
    subtotal,
    market,
    valid: !!market && eligibleCurrency(market, currency),
  };
}

export async function blockedInCart(
  db: Prisma.TransactionClient,
  request: NextRequest,
  owner: string,
  line: Line,
) {
  const selection = cartSelection(request, owner);
  return (await cartPrices(db, [line], selection)).lines[0].unavailable;
}
