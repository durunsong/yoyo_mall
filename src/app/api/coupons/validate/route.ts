import { promotion } from '@/lib/promotion';
import { packagedLocale } from '@/lib/i18n/locale';
import { requestLanguage } from '@/lib/server/storefront-locale';
import { preferenceKeys } from '@/lib/shopping-preferences';
import {
  checkoutPaused,
  missingCheckoutSchema,
} from '@/lib/server/checkout-availability';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { CouponError, validateCouponAndCalculateDiscount } from '@/lib/coupon';
import { cartPrices, cartSelection } from '@/lib/server/cart-pricing';

export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: '请先登录' },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const code: string = body?.code || body?.couponCode || '';

    if (
      typeof code !== 'string' ||
      !code.trim() ||
      (body.code && body.couponCode && body.code !== body.couponCode)
    ) {
      return NextResponse.json(
        { success: false, error: 'INVALID_COUPON', message: '请输入优惠券码' },
        { status: 400 },
      );
    }

    const cartItems = await prisma.cartItem.findMany({
      where: { userId: session.user.id, product: { status: 'PUBLISHED' } },
      select: { productId: true, variantId: true, quantity: true },
    });

    if (cartItems.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'EMPTY_CART',
          message: '购物车为空，无法使用优惠券',
        },
        { status: 400 },
      );
    }

    const { lines, subtotal, currency, market, originalCurrency } =
      await cartPrices(
        prisma,
        cartItems,
        cartSelection(request, session.user.id),
      );
    const shippingAmount = 0;
    if (!currency || subtotal === null) {
      return NextResponse.json(
        { success: false, error: 'INVALID_CURRENCY' },
        { status: 400 },
      );
    }

    const { coupon, discountAmount } = await validateCouponAndCalculateDiscount(
      {
        code,
        currency,
        market,
        originalCurrency,
        lines,
        subtotal,
        shippingAmount,
      },
    );

    const copy = coupon.promotion
      ? promotion.parse(coupon.promotion)[
          packagedLocale(
            await requestLanguage(
              request.cookies.get(preferenceKeys(session.user.id).locale)
                ?.value ?? request.cookies.get('locale')?.value,
              request.headers.get('accept-language'),
            ),
          )
        ]
      : null;
    return NextResponse.json({
      success: true,
      data: {
        estimate: true,
        coupon: {
          id: coupon.id,
          code: coupon.code,
          name: copy?.title ?? coupon.name,
          description: copy?.description ?? coupon.description,
          type: coupon.type,
          value: Number(coupon.value),
          minimumAmount: coupon.minimumAmount
            ? Number(coupon.minimumAmount)
            : null,
        },
        discountAmount,
        currency,
        subtotal,
        shippingAmount,
      },
    });
  } catch (error) {
    if (missingCheckoutSchema(error)) return checkoutPaused();
    if (error instanceof CouponError) {
      return NextResponse.json(
        { success: false, error: error.code, message: error.message },
        { status: 400 },
      );
    }

    console.error('验证优惠券失败:', error);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: '服务器内部错误' },
      { status: 500 },
    );
  }
}
