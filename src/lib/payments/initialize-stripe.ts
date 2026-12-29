import type { Order } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  confirmPayment,
  createPaymentIntent,
  getOrCreateStripeCustomer,
  stripe,
} from '@/lib/stripe';
import { isPaymentIntentAmountMatching } from './stripe-transition';

type Checkout = Order & {
  user: { email: string | null; name: string | null };
  items: unknown[];
};
export class InitializationError extends Error {
  constructor(
    public code = 'PAYMENT_RECONCILIATION_REQUIRED',
    public status = 409,
  ) {
    super(code);
  }
}
function assertAmount(
  order: Order,
  intent: { amount: number; currency: string },
) {
  if (
    !isPaymentIntentAmountMatching({
      stripeAmountInMinorUnits: intent.amount,
      stripeCurrency: intent.currency,
      storedAmount: Number(order.totalAmount),
      storedCurrency: order.currency,
    })
  )
    throw new InitializationError('PAYMENT_AMOUNT_MISMATCH');
}

// Search is eventually consistent: zero or multiple matches never authorize a second create.
async function recover(order: Order) {
  const attempt = await prisma.paymentInitialization.findUniqueOrThrow({
    where: { orderId: order.id },
  });
  let id = attempt.providerTransactionId;
  if (!id) {
    if (!stripe || !/^[-a-zA-Z0-9_]+$/.test(order.id))
      throw new InitializationError();
    const found = await stripe.paymentIntents
      .search({ query: `metadata['orderId']:'${order.id}'`, limit: 2 })
      .catch(() => null);
    if (!found || found.has_more || found.data.length !== 1)
      throw new InitializationError();
    id = found.data[0].id;
  }
  const result = await confirmPayment(id);
  const intent = result.data;
  if (
    !intent ||
    intent.id !== id ||
    intent.metadata?.orderId !== order.id ||
    intent.metadata?.userId !== order.userId
  )
    throw new InitializationError();
  return { ...intent, paymentIntentId: id };
}

async function begin(order: Checkout) {
  const orderId = order.id;
  if (await prisma.paymentInitialization.findUnique({ where: { orderId } }))
    return recover(order);
  if (process.env.PAUSE_CHECKOUT_ATTEMPTS === '1')
    throw new InitializationError('CHECKOUT_PAUSED', 503);
  const customer = await getOrCreateStripeCustomer({
    userId: order.userId,
    email: order.user.email!,
    name: order.user.name || undefined,
  });
  if (!customer.data)
    throw new InitializationError('CUSTOMER_CREATION_FAILED', 503);
  // Only the winner may contact create. Persist the claim before the remote call.
  const claim = await prisma.$transaction(async tx => {
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM orders WHERE id=${orderId} AND status='PENDING' AND "cancellationStartedAt" IS NULL FOR UPDATE`;
    if (!rows.length) throw new InitializationError('CANCELLATION_PENDING');
    return tx.paymentInitialization.createMany({
      data: [{ orderId, provider: 'stripe' }],
      skipDuplicates: true,
    });
  });
  if (!claim.count) return recover(order);
  const result = await createPaymentIntent({
    amount: Number(order.totalAmount),
    currency: order.currency.toLowerCase(),
    orderId,
    customerId: customer.data.id,
    metadata: {
      userId: order.userId,
      orderNumber: order.orderNumber,
      itemCount: String(order.items.length),
    },
    idempotencyKey: `order:${orderId}`,
  });
  if (!result.data) throw new InitializationError();
  return result.data;
}

export async function initializeStripe(order: Checkout) {
  if (order.cancellationStartedAt)
    throw new InitializationError('CANCELLATION_PENDING');
  const orderId = order.id;
  const payments = await prisma.payment.findMany({
    where: { orderId },
    take: 2,
  });
  const existing = payments[0];
  if (existing) {
    const id = existing.providerTransactionId;
    if (
      payments.length > 1 ||
      !id ||
      existing.provider !== 'stripe' ||
      !['PENDING', 'PROCESSING'].includes(existing.status)
    )
      throw new InitializationError();
    if (
      !existing.amount.equals(order.totalAmount) ||
      existing.currency.toUpperCase() !== order.currency.toUpperCase()
    )
      throw new InitializationError('PAYMENT_AMOUNT_MISMATCH');
    const count = await prisma.payment.count({
      where: { provider: 'stripe', providerTransactionId: id },
    });
    if (count !== 1) throw new InitializationError();
    const { data } = await confirmPayment(id);
    if (
      !data?.clientSecret ||
      data.id !== id ||
      data.status === 'canceled' ||
      (data.metadata?.orderId && data.metadata.orderId !== orderId) ||
      (data.metadata?.userId && data.metadata.userId !== order.userId)
    )
      throw new InitializationError();
    assertAmount(order, data);
    return {
      paymentId: existing.id,
      paymentIntentId: id,
      clientSecret: data.clientSecret,
      stripeStatus: data.status,
    };
  }
  const intent = await begin(order);
  const payment = await registerIntent(order, intent);
  // A cancellation may have started while create was in flight. Keep its ledger link but not a payable UI.
  if (
    !(await prisma.order.findFirst({
      where: { id: order.id, status: 'PENDING', cancellationStartedAt: null },
    }))
  )
    throw new InitializationError('CANCELLATION_PENDING');
  return payment;
}

export async function repairForCancellation(order: Order) {
  // Read-only channel reconciliation: never begin/create from the cancellation path.
  return registerIntent(order, await recover(order));
}

async function registerIntent(
  order: Order,
  intent: Awaited<ReturnType<typeof begin>>,
) {
  const orderId = order.id;
  const { paymentIntentId, clientSecret } = intent;
  if (!paymentIntentId) throw new InitializationError();
  // Store a known channel ID independently, so a failed ledger write can be repaired by lookup.
  const recorded = await prisma.paymentInitialization.updateMany({
    where: {
      orderId,
      provider: 'stripe',
      OR: [
        { providerTransactionId: null },
        { providerTransactionId: paymentIntentId },
      ],
    },
    data: { providerTransactionId: paymentIntentId },
  });
  if (!recorded.count || !clientSecret || intent.status === 'canceled')
    throw new InitializationError();
  assertAmount(order, intent);
  const paymentId = await prisma.$transaction(async tx => {
    const [attempt] = await tx.$queryRaw<
      { paymentId: string | null }[]
    >`SELECT "paymentId" FROM payment_initializations WHERE "orderId"=${orderId} FOR UPDATE`;
    const [current] = await tx.$queryRaw<
      { status: string }[]
    >`SELECT status FROM orders WHERE id=${orderId} FOR UPDATE`;
    if (current?.status !== 'PENDING' || !attempt)
      throw new InitializationError();
    if (attempt.paymentId) return attempt.paymentId;
    const duplicate = await tx.payment.findFirst({
      where: {
        OR: [
          { orderId },
          { provider: 'stripe', providerTransactionId: paymentIntentId },
        ],
      },
    });
    if (duplicate) throw new InitializationError();
    const payment = await tx.payment.create({
      data: {
        orderId,
        paymentMethod: 'CREDIT_CARD',
        provider: 'stripe',
        providerTransactionId: paymentIntentId,
        amount: order.totalAmount,
        currency: order.currency,
        status: 'PENDING',
      },
    });
    await tx.paymentInitialization.update({
      where: { orderId },
      data: { paymentId: payment.id },
    });
    return payment.id;
  });
  return {
    paymentId,
    paymentIntentId,
    clientSecret,
    stripeStatus: intent.status,
  };
}
