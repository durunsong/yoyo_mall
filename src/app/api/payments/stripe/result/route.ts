import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { confirmPayment } from '@/lib/stripe';
import { reconcileStripePayment } from '@/lib/payments/apply-stripe-transition';

async function cleanup(orderId: string, userId: string) {
  if (process.env.PAUSE_CART_CLEANUP === '1') return 'REVIEW';
  return prisma.$transaction(async tx => {
    const claim = await tx.order.updateMany({
      where: {
        id: orderId,
        userId,
        resumedPayment: false,
        cartCleanedAt: null,
        status: { in: ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'] },
        payments: { some: { status: 'COMPLETED' } },
      },
      data: { cartCleanedAt: new Date() },
    });
    if (!claim.count) return 'SKIP';
    const lines = await tx.orderItem.findMany({
      where: { orderId },
      orderBy: { sourceCartItemId: 'asc' },
    });
    for (const line of lines) {
      if (!line.sourceCartItemId || !line.productId) continue;
      const where = {
        id: line.sourceCartItemId,
        userId,
        productId: line.productId,
        variantId: line.variantId,
      };
      // Both branches match the original row ID only, never a new row with the same SKU.
      const removed = await tx.cartItem.deleteMany({
        where: { ...where, quantity: line.quantity },
      });
      if (!removed.count)
        await tx.cartItem.updateMany({
          where: { ...where, quantity: { gt: line.quantity } },
          data: { quantity: { decrement: line.quantity } },
        });
    }
    return 'DONE';
  });
}
export async function POST(request: NextRequest) {
  const userId = (await auth())?.user?.id;
  if (!userId) return NextResponse.json({ state: 'LOGIN' }, { status: 401 });
  const orderId = (await request.json().catch(() => null))?.orderId;
  if (typeof orderId !== 'string' || !orderId)
    return NextResponse.json({ state: 'MISSING' }, { status: 400 });
  const read = () =>
    prisma.order.findFirst({
      where: { id: orderId, userId },
      include: {
        payments: true,
        items: { select: { sourceCartItemId: true } },
      },
    });
  let order = await read();
  if (!order) return NextResponse.json({ state: 'MISSING' }, { status: 404 });
  const payment = order.payments[0];
  let retryable = false;
  if (
    payment &&
    order.payments.length === 1 &&
    payment.provider === 'stripe' &&
    payment.providerTransactionId &&
    ['PENDING', 'PROCESSING'].includes(payment.status) &&
    order.status === 'PENDING'
  ) {
    try {
      const id = payment.providerTransactionId;
      const { data } = await confirmPayment(id);
      if (!data) throw Error('channel unavailable');
      await reconcileStripePayment({
        ownerId: userId,
        paymentId: payment.id,
        paymentIntentId: id,
        observedId: data.id,
        eventType: `payment_intent.${data.status}`,
        stripeStatus: data.status,
        stripeCurrency: data.currency,
        stripeAmountInMinorUnits: data.amount,
        receivedMinor: data.amount_received,
        lastPaymentError: data.errorCode,
        metadata: data.metadata,
      });
      retryable = [
        'requires_payment_method',
        'requires_action',
        'requires_confirmation',
      ].includes(data.status);
    } catch {
      /* A webhook may already have committed. Re-read before presenting a result. */
    }
    order = await read();
    if (!order) return NextResponse.json({ state: 'MISSING' }, { status: 404 });
  }
  if (order.status === 'CANCELLED' || order.status === 'REFUNDED')
    return NextResponse.json({ state: order.status });
  if (
    order.payments.length === 1 &&
    order.payments[0].status === 'COMPLETED' &&
    ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(order.status)
  ) {
    const result = order.resumedPayment
      ? 'SKIP'
      : !order.items.length || order.items.some(row => !row.sourceCartItemId)
        ? 'REVIEW'
        : await cleanup(order.id, userId).catch(() => 'RETRY');
    return NextResponse.json({
      state: 'PAID',
      orderNumber: order.orderNumber,
      cleanup: result,
    });
  }
  return NextResponse.json({
    state:
      retryable && order.payments[0]?.status === 'PENDING'
        ? 'RETRY'
        : 'PROCESSING',
  });
}
