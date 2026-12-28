/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { confirmPayment, verifyWebhookSignature } from '@/lib/stripe';
import { applyStripePaymentTransition } from '@/lib/payments/apply-stripe-transition';
import { POST as confirm } from './confirm/route';
import { POST as webhook } from './webhook/route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('next/headers', () => ({
  headers: async () => new Headers({ 'stripe-signature': 'fixture' }),
}));
jest.mock('@/lib/stripe', () => ({
  confirmPayment: jest.fn(),
  verifyWebhookSignature: jest.fn(),
}));
const suite =
  process.env.YOYO_TRANSITION_TEST === '1' ? describe : describe.skip;
const post = (body: object) =>
  new NextRequest('http://localhost/api', {
    method: 'POST',
    body: JSON.stringify(body),
  });
suite('payment transaction and entry points', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_transition_test')
      throw Error('test only');
    process.env.STRIPE_WEBHOOK_SECRET = 'test-only';
  });
  afterAll(() => prisma.$disconnect());
  async function fixture() {
    const id = randomUUID();
    const user = await prisma.user.create({
      data: { email: id + '@example.invalid' },
    });
    (auth as jest.Mock).mockResolvedValue({ user });
    const p = await prisma.product.create({
      data: {
        sku: id,
        slug: id,
        price: 10,
        name: id,
        category: { create: { name: id, slug: id } },
        inventory: { create: { quantity: 3, reservedQuantity: 1 } },
      },
      include: { inventory: true },
    });
    const order = await prisma.order.create({
      data: {
        userId: user.id,
        orderNumber: id,
        subtotal: 10,
        totalAmount: 9,
        couponCode: id,
        items: {
          create: {
            productId: p.id,
            unitPrice: 10,
            totalPrice: 10,
            quantity: 1,
            productSnapshot: {},
            reservationStatus: 'HELD',
            reservedUnits: 1,
            reservationInventoryId: p.inventory!.id,
          },
        },
        couponRedemption: {
          create: {
            coupon: {
              create: { name: id, code: id, type: 'FIXED_AMOUNT', value: 1 },
            },
          },
        },
        payments: {
          create: {
            provider: 'stripe',
            providerTransactionId: id,
            paymentMethod: 'CREDIT_CARD',
            amount: 9,
            currency: 'USD',
          },
        },
      },
      include: { payments: true },
    });
    const paymentId = order.payments[0].id;
    const intent = {
      id,
      amount: 900,
      amount_received: 900,
      currency: 'usd',
      created: 1,
      status: 'succeeded',
      metadata: { orderId: order.id, userId: user.id },
    };
    const notify = (status = 'succeeded', extra = {}, created = 1700000000) => {
      (verifyWebhookSignature as jest.Mock).mockReturnValue({
        success: true,
        data: {
          type: 'payment_intent.' + status,
          created,
          data: { object: { ...intent, status, ...extra } },
        },
      });
      return webhook(post({}));
    };
    const check = (extra = {}) => {
      (confirmPayment as jest.Mock).mockResolvedValue({
        success: true,
        data: { ...intent, ...extra },
      });
      return confirm(post({ paymentId, paymentIntentId: id }));
    };
    const read = () =>
      prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
        include: {
          order: {
            include: {
              items: true,
              couponRedemption: { include: { coupon: true } },
            },
          },
        },
      });
    const apply = (status: string) =>
      prisma.$transaction(tx =>
        applyStripePaymentTransition(tx, {
          paymentIntentId: id,
          eventType: 'payment_intent.' + status,
          stripeStatus: status,
          receivedMinor: 900,
          stripeAmountInMinorUnits: 900,
          stripeCurrency: 'usd',
        }),
      );
    return { id, notify, check, read, apply };
  }
  it('retains both holds across decline and processing, commits once and returns stored status after a late failure', async () => {
    const { notify, read, check, apply } = await fixture();
    expect(
      (
        await notify('payment_failed', {
          status: 'requires_payment_method',
          last_payment_error: { code: 'card_declined' },
        })
      ).ok,
    ).toBe(true);
    expect(await read()).toMatchObject({
      status: 'PENDING',
      metadata: { lastError: 'card_declined' },
      order: { status: 'PENDING', items: [{ reservationStatus: 'HELD' }] },
    });
    expect(
      (await (await check({ status: 'processing' })).json()).data.payment
        .status,
    ).toBe('PROCESSING');
    expect((await read()).order.couponRedemption?.status).toBe('HELD');
    await notify();
    await notify('succeeded', {}, 1800000000);
    expect(await apply('requires_payment_method')).toMatchObject({
      paymentStatus: 'COMPLETED',
      orderStatus: 'CONFIRMED',
      firstApplied: false,
    });
    expect(Number((await read()).receivedMinor)).toBe(900);
    expect(await read()).toMatchObject({
      paidAt: new Date(1700000000000),
      order: {
        items: [{ reservationStatus: 'COMMITTED' }],
        couponRedemption: { coupon: { usageCount: 1 } },
      },
    });
  });
  it('rolls back a mid-commit failure, then converges across concurrent confirm and webhook', async () => {
    const { notify, check, read } = await fixture();
    await prisma.$executeRawUnsafe(
      'ALTER TABLE coupons ADD CONSTRAINT test_fail_redemption CHECK(false) NOT VALID',
    );
    try {
      expect((await notify()).status).toBe(500);
      expect(await read()).toMatchObject({
        status: 'PENDING',
        order: { status: 'PENDING', items: [{ reservationStatus: 'HELD' }] },
      });
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE coupons DROP CONSTRAINT test_fail_redemption',
      );
    }
    const replies = await Promise.all([check(), notify()]);
    expect(replies.map(r => r.status)).toEqual([200, 200]);
    expect(await read()).toMatchObject({
      status: 'COMPLETED',
      order: { couponRedemption: { coupon: { usageCount: 1 } } },
    });
  });
  it('quarantines wrong ownership, wrong received amount, and late success following cancellation', async () => {
    const { id, notify, check, apply, read } = await fixture();
    expect((await check({ id: 'other' })).status).toBe(409);
    expect(
      (await notify('succeeded', { metadata: { orderId: 'other' } })).ok,
    ).toBe(false);
    expect((await notify('succeeded', { amount_received: 5 })).ok).toBe(false);
    await apply('canceled');
    expect((await notify()).ok).toBe(false);
    expect(await read()).toMatchObject({
      status: 'CANCELLED',
      order: {
        status: 'CANCELLED',
        items: [{ reservationStatus: 'RELEASED' }],
      },
    });
    expect(
      await prisma.paymentReview.count({
        where: { providerTransactionId: id },
      }),
    ).toBeGreaterThanOrEqual(2);
  });
  it('rejects bad signatures without writing any status', async () => {
    const { read } = await fixture();
    (verifyWebhookSignature as jest.Mock).mockReturnValue({ success: false });
    expect((await webhook(post({}))).status).toBe(400);
    expect((await read()).status).toBe('PENDING');
  });
});
