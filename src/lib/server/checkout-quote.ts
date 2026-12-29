import { optionImage } from './variants';
import { createHash, randomUUID } from 'node:crypto';
import { Prisma, type MarketConfig, type ShippingZone } from '@prisma/client';
import { deliverable } from '@/lib/shipping-address';
import { z } from 'zod';
import { validateCouponAndCalculateDiscount } from '@/lib/coupon';
import { requiresHold, StockUnavailable } from '@/lib/payments/reservations';
import { isCheckoutAmount, SUPPORTED_CURRENCIES } from '@/lib/payments/stripe-transition';
import { calculateCheckoutTotals } from '@/lib/pricing';
import {
  InvalidShipping,
  resolveMarket,
  selectShippingZone,
} from './order-shipping';

export const quoteLines = z
  .array(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().min(1).optional(),
      quantity: z.number().int().min(1).max(100),
    }),
  )
  .min(1);

type Lines = z.infer<typeof quoteLines>;
type Client = Prisma.TransactionClient;
export class PricingError extends Error {}

export async function checkCart(db: Client, userId: string, lines: Lines) {
  const cart = await db.cartItem.findMany({
    where: { userId, product: { status: 'PUBLISHED' } },
  });
  const key = (line: {
    productId: string;
    variantId?: string | null;
    quantity: number;
  }) => JSON.stringify([line.productId, line.variantId ?? null, line.quantity]);
  if (
    JSON.stringify(lines.map(key).sort()) !==
    JSON.stringify(cart.map(key).sort())
  ) {
    throw new PricingError('CART_CHANGED');
  }
  return cart;
}

function pricePolicy(market: MarketConfig) {
  const { taxRate, dutyRate, dutyThreshold, insuranceRate, quoteTtlSeconds } =
    market;
  if (
    !taxRate ||
    !dutyRate ||
    !insuranceRate ||
    !quoteTtlSeconds ||
    quoteTtlSeconds < 1 ||
    (dutyRate.gt(0) && !dutyThreshold) ||
    [
      taxRate,
      dutyRate,
      dutyThreshold,
      insuranceRate,
      market.minOrderAmount,
    ].some(n => n?.lt(0))
  ) {
    return null;
  }
  return { taxRate, dutyRate, dutyThreshold, insuranceRate, quoteTtlSeconds };
}

function pricedZone(zone: ShippingZone): zone is ShippingZone & { baseFee: Prisma.Decimal } {
  return !!zone.baseFee && ![
    zone.baseFee,
    zone.perKgFee,
    zone.fuelSurcharge,
    zone.freeShippingThreshold,
    zone.maxWeight,
  ].some(n => n?.lt(0));
}

// Filter before advertising a destination. The basket must still check currency,
// category, weight and the actual selected zone again inside the order transaction.
export async function checkoutDestinations(db: Client) {
  const markets = await db.marketConfig.findMany({
    where: deliverable,
    include: { shippingZones: { where: { enabled: true } } },
    orderBy: { countryName: 'asc' },
  });
  return markets.filter(market =>
    Object.hasOwn(SUPPORTED_CURRENCIES, market.currency.toUpperCase()) &&
    pricePolicy(market) && market.shippingZones.some(pricedZone),
  ).map(({ countryCode, countryName, requiresPostalCode }) => ({
    countryCode, countryName, requiresPostalCode,
  }));
}

export async function priceBasket(
  db: Client,
  market: Awaited<ReturnType<typeof resolveMarket>>,
  items: Lines,
  code?: string,
) {
  const currency = market.currency.toUpperCase();
  const policy = pricePolicy(market);
  if (!policy) throw new InvalidShipping('country');
  const { taxRate, dutyRate, dutyThreshold, insuranceRate, quoteTtlSeconds } = policy;
  const products = await db.product.findMany({
    where: { id: { in: items.map(i => i.productId) }, status: 'PUBLISHED' },
    include: {
      inventory: true,
      category: { select: { slug: true, name: true } },
      images: { select: { url: true, id: true }, orderBy: { sortOrder: 'asc' } },
      _count: { select: { variants: true } },
      variants: {
        where: { isActive: true },
        include: { inventory: true, attributes: true },
      },
    },
  });
  let value = new Prisma.Decimal(0);
  let weight = new Prisma.Decimal(0);
  let missingWeight = false;
  const lines = items.map(item => {
    const product = products.find(p => p.id === item.productId);
    if (!product) throw new StockUnavailable('PRODUCT_NOT_AVAILABLE');
    if (
      [product.categoryId, product.category.slug, product.category.name].some(
        v => market.restrictedCategories.includes(v),
      )
    )
      throw new InvalidShipping('country');
    if (!item.variantId && product._count.variants) throw new PricingError('VARIANT_REQUIRED');
    const variant = product.variants.find(v => v.id === item.variantId);
    if (item.variantId && !variant) throw new PricingError('VARIANT_NOT_FOUND');
    const stock = variant ? variant.inventory : product.inventory;
    if (
      requiresHold(product) &&
      (!stock || stock.quantity - stock.reservedQuantity < item.quantity)
    )
      throw new StockUnavailable('INSUFFICIENT_STOCK');
    const price = variant?.price ?? product.price;
    if (
      product.currency.toUpperCase() !== currency ||
      !isCheckoutAmount(price.toNumber(), currency)
    )
      throw new PricingError('INVALID_CURRENCY');
    const totalPrice = price.mul(item.quantity);
    value = value.add(totalPrice);
    const unitWeight = variant?.weight ?? product.weight;
    if (!unitWeight || unitWeight.lt(0)) missingWeight = true;
    else weight = weight.add(unitWeight.mul(item.quantity));
    return {
      ...item,
      unitPrice: price.toNumber(),
      totalPrice: totalPrice.toNumber(),
      productSnapshot: {
        id: product.id,
        name: product.name,
        sku: variant?.sku ?? product.sku,
        price: price.toNumber(),
        currency,
        image: optionImage(product.images, variant?.imageId) ?? null,
        weight: unitWeight?.toNumber() ?? null,
        originCountry: product.originCountry,
        hsCode: product.hsCode,
        materials: product.materials,
        variant: variant
          ? {
              id: variant.id,
              name: variant.name,
              sku: variant.sku,
              attributes: variant.attributes,
            }
          : null,
      },
    };
  });
  if (market.minOrderAmount && value.lt(market.minOrderAmount))
    throw new PricingError('ORDER_BELOW_MINIMUM');
  const zone = selectShippingZone(market, weight.toNumber());
  if (
    !pricedZone(zone) ||
    (missingWeight && (zone.maxWeight || zone.perKgFee?.gt(0)))
  )
    throw new InvalidShipping('country');
  const component = (amount: Prisma.Decimal) =>
    currency === 'JPY'
      ? amount.toNumber()
      : amount.toDecimalPlaces(2).toNumber();
  const shipping =
    zone.freeShippingThreshold?.gt(0) && value.gte(zone.freeShippingThreshold)
      ? 0
      : component(
          zone.baseFee
            .add(weight.mul(zone.perKgFee ?? 0))
            .add(zone.fuelSurcharge ?? 0),
        );
  const subtotal = value.toNumber();
  const coupon = code
    ? await validateCouponAndCalculateDiscount(
        { code, currency, subtotal, shippingAmount: shipping },
        db,
      )
    : null;
  const amounts = {
    subtotal,
    shipping,
    tax: component(value.mul(taxRate)),
    duty:
      dutyThreshold && value.lte(dutyThreshold)
        ? 0
        : component(value.mul(dutyRate)),
    insurance: component(value.mul(insuranceRate)),
    discount: coupon?.discountAmount ?? 0,
  };
  if (!Object.values(amounts).every(n => isCheckoutAmount(n, currency)))
    throw new PricingError('INVALID_AMOUNT');
  const totals = calculateCheckoutTotals(amounts);
  if (!isCheckoutAmount(totals.total, currency))
    throw new PricingError('INVALID_AMOUNT');
  return {
    lines,
    totals: { ...totals, currency, delivery: zone.name },
    zone,
    coupon: coupon?.coupon,
    quoteTtlSeconds,
  };
}

// A server-issued review, not a payment or inventory reservation. Never store raw address data here.
export async function reviewQuote(
  db: Client,
  userId: string,
  input: { quoteId?: string; items: Lines },
  market: Awaited<ReturnType<typeof resolveMarket>>,
  basket: Awaited<ReturnType<typeof priceBasket>>,
) {
  const { quoteId, ...selection } = input;
  const { lines, zone, coupon, totals, quoteTtlSeconds } = basket;
  const prices = lines.map(({ productId, variantId, quantity, unitPrice }) => ({
    productId,
    variantId,
    quantity,
    unitPrice,
  }));
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify([
        1,
        userId,
        { ...selection, items: prices },
        totals,
        market.id,
        market.updatedAt,
        zone.id,
        zone.updatedAt,
        coupon?.id,
        coupon?.updatedAt,
      ]),
    )
    .digest('hex');
  const now = new Date();
  if (quoteId) {
    const used = await db.checkoutQuote.deleteMany({
      where: { id: quoteId, userId, fingerprint, expiresAt: { gt: now } },
    });
    if (used.count === 1) return null;
  }
  const review = {
    id: randomUUID(),
    expiresAt: new Date(now.getTime() + quoteTtlSeconds * 1000),
    fingerprint,
  };
  await db.checkoutQuote.upsert({
    where: { userId },
    create: { userId, ...review },
    update: review,
  });
  return { ...totals, prices, id: review.id, expiresAt: review.expiresAt };
}
