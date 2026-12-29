import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { deliverable } from '@/lib/shipping-address';
import { InvalidShipping, resolveMarket } from '@/lib/server/order-shipping';
import {
  priceBasket,
  PricingError,
  quoteLines,
} from '@/lib/server/checkout-quote';
import { StockUnavailable } from '@/lib/payments/reservations';
import { CouponError } from '@/lib/coupon';

export async function GET() {
  const destinations = await prisma.marketConfig.findMany({
    where: deliverable,
    select: { countryCode: true, countryName: true },
    orderBy: { countryName: 'asc' },
  });
  return NextResponse.json({ destinations });
}

const schema = z.object({
  country: z.string().trim().min(1).toUpperCase(),
  items: quoteLines,
  couponCode: z.string().optional(),
});
export async function POST(request: Request) {
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400 });
  const { country, items, couponCode } = input.data;
  try {
    const market = await resolveMarket(prisma, country);
    const { totals } = await priceBasket(prisma, market, items, couponCode);
    return NextResponse.json({ estimate: totals });
  } catch (error) {
    if (
      error instanceof InvalidShipping ||
      error instanceof StockUnavailable ||
      error instanceof PricingError ||
      error instanceof CouponError
    ) {
      return NextResponse.json(
        { error: error instanceof CouponError ? error.code : 'ESTIMATE_UNAVAILABLE' },
        { status: 400 },
      );
    }
    throw error;
  }
}
