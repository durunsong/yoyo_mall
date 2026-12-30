import { audit } from '@/lib/server/admin-audit';
import { recordMessage, deliverMessage } from '@/lib/server/order-messages';
import { scheduleShopping, settlement } from '@/lib/server/funnel';
import type { Payment, Prisma, RefundOperation } from '@prisma/client';
import type Stripe from 'stripe';
import { prisma } from '@/lib/prisma';
import { stripe, createRefund } from '@/lib/stripe';
import { getRefundMinorUnits } from './refund';
import { fromStripeMinorUnits, toStripeMinorUnits } from './stripe-transition';
import { recordPaymentReview } from './apply-stripe-transition';

export class RefundConflict extends Error {}
type Input = {
  operationId: string;
  returnId?: string;
  amount?: number;
  reason: 'duplicate' | 'fraudulent' | 'requested_by_customer';
};
type Ledger = Pick<
  Payment,
  'receivedMinor' | 'metadata' | 'currency' | 'amount'
> & { refunds: RefundOperation[] };
export function refundSummary(payment: Ledger) {
  const total = Number(payment.receivedMinor);
  const legacy =
    payment.metadata &&
    typeof payment.metadata === 'object' &&
    !Array.isArray(payment.metadata)
      ? payment.metadata
      : null;
  let refundedAmount = 0,
    inFlight = 0;
  const operations = payment.refunds.map(row => {
    const amount = Number(row.amountMinor);
    if (row.state === 'SUCCEEDED') refundedAmount += amount;
    if (row.state === 'PENDING') inFlight += amount;
    return {
      id: row.id,
      returnId: row.returnId ?? undefined,
      state: row.state,
      amount,
      fullBalance: row.fullBalance,
      reason: row.reason,
    };
  });
  // Never merge a historical cumulative total into the per-operation ledger.
  const review =
    !total ||
    legacy?.refundedAmount !== undefined ||
    !!legacy?.lastRefundId ||
    total < refundedAmount + inFlight;
  return {
    operations,
    review,
    refundedAmount,
    inFlight,
    available: review ? 0 : total - refundedAmount - inFlight,
    fullyRefunded: !review && refundedAmount === total,
    currency: payment.currency,
  };
}
async function locked(tx: Prisma.TransactionClient, orderId: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM payments WHERE "orderId"=${orderId} AND provider='stripe' AND status IN ('COMPLETED','REFUNDED') ORDER BY id FOR UPDATE`;
  if (rows.length !== 1) throw new RefundConflict();
  const payment = await tx.payment.findUniqueOrThrow({
    where: { id: rows[0].id },
    include: {
      refunds: true,
      order: { select: { currency: true, totalAmount: true } },
    },
  });
  const pi = payment.providerTransactionId;
  if (
    !pi ||
    !payment.amount.equals(payment.order.totalAmount) ||
    payment.currency.toUpperCase() !== payment.order.currency.toUpperCase() ||
    refundSummary(payment).review ||
    Number(payment.receivedMinor) !==
      toStripeMinorUnits(Number(payment.amount), payment.currency) ||
    (await tx.payment.count({
      where: { provider: 'stripe', providerTransactionId: pi },
    })) !== 1
  )
    throw new RefundConflict();
  return { ...payment, pi };
}
async function reserve(orderId: string, userId: string, input: Input) {
  return prisma.$transaction(async tx => {
    const payment = await locked(tx, orderId);
    const { pi, currency } = payment;
    const existing = await tx.refundOperation.findUnique({
      where: { id: input.operationId },
    });
    if (existing) {
      if (
        existing.paymentId !== payment.id ||
        existing.returnId !== (input.returnId ?? null) ||
        existing.reason !== input.reason ||
        existing.fullBalance !== (input.amount === undefined) ||
        (input.amount !== undefined &&
          toStripeMinorUnits(input.amount, currency) !==
            Number(existing.amountMinor))
      )
        throw new RefundConflict();
      return { operation: existing, pi, fresh: false };
    }
    if (
      !stripe ||
      process.env.PAUSE_REFUNDS === '1' ||
      payment.status !== 'COMPLETED' ||
      (await tx.paymentReview.findFirst({
        where: {
          providerTransactionId: pi,
          reason: 'REFUND_CONFLICT',
          resolvedAt: null,
        },
      }))
    )
      throw new RefundConflict();
    const { refundedAmount, inFlight } = refundSummary(payment);
    if (payment.refunds.some(r => r.returnId && r.state === 'PENDING')) throw new RefundConflict();
    if (input.returnId) {
      const claim = await tx.orderReturn.findFirst({
        where: { id: input.returnId, item: { orderId }, kind: 'RETURN', stage: { in: ['RECEIVED', 'DISPOSED'] } },
      });
      if (!claim || inFlight || input.reason !== 'requested_by_customer') throw new RefundConflict();
    }
    const amountMinor = getRefundMinorUnits(
      input.amount,
      Number(payment.receivedMinor),
      refundedAmount,
      currency,
      inFlight,
    );
    const operation = await tx.refundOperation.create({
      data: {
        id: input.operationId,
        returnId: input.returnId,
        paymentId: payment.id,
        currency,
        reason: input.reason,
        fullBalance: input.amount === undefined,
        amountMinor,
        requestedBy: userId,
      },
    });
    await audit(tx,userId,'refund',orderId,operation.id,'PENDING');
    return { operation, pi, fresh: true };
  });
}
function intentId(ref: Stripe.Refund['payment_intent']) {
  return typeof ref === 'string' ? ref : ref?.id;
}
export async function reconcileRefund(
  refund: Stripe.Refund,
  successTime?: Date,
) {
  const pi = intentId(refund.payment_intent);
  if (!pi) throw new RefundConflict();
  try {
    const { orderId, operationId } = refund.metadata ?? {};
    if (!orderId || !operationId || !refund.id) throw new RefundConflict();
    const messageId = await prisma.$transaction(async tx => {
      const payment = await locked(tx, orderId);
      const operation = payment.refunds.find(item => item.id === operationId);
      if (
        !operation ||
        payment.pi !== pi ||
        operation.currency.toLowerCase() !== refund.currency.toLowerCase() ||
        Number(operation.amountMinor) !== refund.amount ||
        (operation.providerRefundId && operation.providerRefundId !== refund.id)
      )
        throw new RefundConflict();
      const state =
        refund.status === 'succeeded'
          ? 'SUCCEEDED'
          : refund.status === 'failed' || refund.status === 'canceled'
            ? 'FAILED'
            : 'PENDING';
      if (operation.state !== 'PENDING') {
        if (state !== 'PENDING' && state !== operation.state)
          throw new RefundConflict();
        if (state === 'SUCCEEDED' && !operation.succeededAt && successTime)
          await tx.refundOperation.update({
            where: { id: operation.id },
            data: { succeededAt: successTime },
          });
        return;
      }
      await tx.refundOperation.update({
        where: { id: operation.id },
        data: {
          providerRefundId: refund.id,
          state,
          succeededAt: state === 'SUCCEEDED' ? successTime : null,
        },
      });
      const totals = refundSummary({
        ...payment,
        refunds: await tx.refundOperation.findMany({
          where: { paymentId: payment.id },
        }),
      });
      if (totals.review) throw new RefundConflict();
      if (totals.fullyRefunded) {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'REFUNDED' },
        });
        await tx.order.update({
          where: { id: orderId },
          data: { status: 'REFUNDED' },
        });
      }
      if (state === 'SUCCEEDED') return recordMessage(tx,orderId,{
        kind:'refund',id:operation.id,currency:operation.currency,
        amount:fromStripeMinorUnits(Number(operation.amountMinor),operation.currency),
      });
    });
    if (messageId) await deliverMessage(orderId, messageId).catch(() => undefined);
    if (refund.status === 'succeeded') scheduleShopping(() => settlement(orderId));
  } catch (error) {
    if (error instanceof RefundConflict)
      await recordPaymentReview(pi, 'REFUND_CONFLICT');
    throw error;
  }
}
async function lookup(pi: string) {
  if (!stripe) throw new RefundConflict();
  const page = await stripe.refunds.list({ payment_intent: pi, limit: 100 });
  if (page.has_more) throw new RefundConflict();
  return page.data;
}
export async function reconcileCharge(charge: Stripe.Charge) {
  const pi = intentId(charge.payment_intent);
  if (!pi) throw new RefundConflict();
  const payment = await prisma.payment.findFirst({
    where: { provider: 'stripe', providerTransactionId: pi },
  });
  if (
    !payment ||
    payment.currency.toLowerCase() !== charge.currency.toLowerCase() ||
    Number(payment.receivedMinor) !== charge.amount ||
    !Number.isSafeInteger(charge.amount_refunded) ||
    charge.amount_refunded < 0 ||
    charge.amount_refunded > charge.amount
  )
    throw new RefundConflict();
  const embedded = charge.refunds?.data ?? [];
  const details =
    charge.refunds &&
    !charge.refunds.has_more &&
    embedded.length &&
    embedded.reduce((sum, row) => sum + row.amount, 0) >= charge.amount_refunded
      ? embedded
      : await lookup(pi);
  if (
    !details.length ||
    details.some(r => intentId(r.payment_intent) !== pi) ||
    details.reduce((sum, row) => sum + row.amount, 0) < charge.amount_refunded
  ) {
    await recordPaymentReview(pi, 'REFUND_CONFLICT');
    throw new RefundConflict();
  }
  for (const item of details) await reconcileRefund(item);
}
export async function requestRefund(
  orderId: string,
  userId: string,
  input: Input,
) {
  const { operation, pi, fresh } = await reserve(orderId, userId, input);
  if (fresh) {
    const response = await createRefund({
      paymentIntentId: pi,
      amountInMinorUnits: Number(operation.amountMinor),
      currency: operation.currency,
      reason: input.reason,
      metadata: { operationId: operation.id, orderId },
      idempotencyKey: `refund:${operation.id}`,
    });
    const item = response.data;
    if (item) {
      if (
        item.metadata?.operationId !== operation.id ||
        intentId(item.payment_intent) !== pi
      )
        throw new RefundConflict();
      await reconcileRefund(
        item,
        item.status === 'succeeded' && item.created
          ? new Date(item.created * 1000)
          : undefined,
      );
    }
  } else if (operation.state === 'PENDING') {
    // An uncertain outcome is a read-only retry, even after the Stripe idempotency window.
    const rows = await lookup(pi).catch(() => []);
    const matched = rows.filter(r => r.metadata?.operationId === operation.id);
    if (matched.length > 1) throw new RefundConflict();
    if (matched[0]) await reconcileRefund(matched[0]);
  }
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { id: operation.paymentId },
    include: { refunds: true },
  });
  const current = payment.refunds.find(row => row.id === operation.id)!;
  return {
    ...refundSummary(payment),
    operationId: operation.id,
    state: current.state,
  };
}
