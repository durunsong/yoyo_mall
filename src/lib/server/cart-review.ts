import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { CouponError, validateCouponAndCalculateDiscount } from '@/lib/coupon';
import type { Draft } from '@/lib/cart/guest';
import { cartPrices } from './cart-pricing';

type Selection = {
  owner: string | null;
  previous: string;
  country: string;
  currency: string;
  revision: number;
  couponCode?: string;
  draft?: Draft;
};

// The version is a comparison, not authority: re-read and reprice under the cart lock on PUT.
export async function reviewCart(
  db: Prisma.TransactionClient,
  selection: Selection,
) {
  const { owner, previous, country, currency, revision, couponCode, draft } =
    selection;
  const items = owner
    ? await db.cartItem.findMany({
        where: { userId: owner, product: { status: 'PUBLISHED' } },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          productId: true,
          variantId: true,
          quantity: true,
          updatedAt: true,
        },
      })
    : (draft?.items ?? []);
  const target = await cartPrices(db, items, `${country}.${currency}`);
  if (!target.valid || target.market?.salesRevision !== revision) return null;
  const original = await cartPrices(db, items, previous);
  const lines = target.lines.map((line, i) => ({
    ...line,
    before: original.lines[i].price,
    beforeCurrency: original.lines[i].currency,
  }));
  let couponError: string | undefined;
  let discount = 0;
  let couponVersion: Date | undefined;
  if (couponCode) {
    if (target.subtotal === null || !items.length) couponError = 'UNAVAILABLE';
    else {
      try {
        const result = await validateCouponAndCalculateDiscount(
          {
            code: couponCode,
            lines: target.lines,
            currency,
            market: target.market,
            originalCurrency: target.originalCurrency,
            subtotal: target.subtotal,
            shippingAmount: 0,
          },
          db,
        );
        discount = result.discountAmount;
        couponVersion = result.coupon.updatedAt;
      } catch (error) {
        if (!(error instanceof CouponError)) throw error;
        couponError = error.code;
      }
    }
  }
  const summary = {
    lines,
    subtotal: target.subtotal,
    currency,
    couponError,
    discount,
  };
  const version = createHash('sha256')
    .update(
      JSON.stringify([
        owner,
        previous,
        country,
        currency,
        revision,
        draft?.batchId,
        items,
        original.lines,
        target.market.id,
        summary,
        couponCode,
        couponVersion,
      ]),
    )
    .digest('hex');
  return { ...summary, version };
}
