import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkoutPaused, missingCheckoutSchema } from '@/lib/server/checkout-availability';
import { InvalidShipping, resolveMarket } from '@/lib/server/order-shipping';
import {
  checkoutDestinations,
  priceBasket,
  PricingError,
  quoteLines,
} from '@/lib/server/checkout-quote';
import { StockUnavailable } from '@/lib/payments/reservations';
import { CouponError } from '@/lib/coupon';

export async function GET() {
  try {
    const markets = await checkoutDestinations(prisma);
    const destinations = markets.map(({ countryCode, countryName }) => ({ countryCode, countryName }));
    return NextResponse.json({ destinations });
  } catch (error) {
    if (missingCheckoutSchema(error)) return checkoutPaused();
    throw error;
  }
}

const schema = z.object({
  country: z.string().trim().min(1).toUpperCase(),
  items: quoteLines,
  postalCode:z.string().trim().max(32).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  couponCode: z.string().optional(),
});
export async function POST(request: Request) {
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400 });
  const { country, items, couponCode } = input.data;
  try {
    const market = await resolveMarket(prisma, country);
    const { totals } = await priceBasket(prisma, market, items, couponCode, input.data.currency,input.data.postalCode);
    return NextResponse.json({ estimate: totals });
  } catch (error) {
    if (missingCheckoutSchema(error)) return checkoutPaused();
    if (
      error instanceof InvalidShipping ||
      error instanceof StockUnavailable ||
      error instanceof PricingError ||
      error instanceof CouponError
    ) {
      return NextResponse.json(
        { error: error instanceof CouponError ? error.code : 'ESTIMATE_UNAVAILABLE',reason:error instanceof InvalidShipping ? error.reason : error instanceof PricingError ? error.message : undefined },
        { status: 400 },
      );
    }
    throw error;
  }
}
