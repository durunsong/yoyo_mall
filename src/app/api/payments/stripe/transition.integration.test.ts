/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/resend';
import { deliverMessage } from '@/lib/server/order-messages';
jest.mock('@/lib/resend', () => ({
  sendEmail: jest.fn().mockResolvedValue({ success: true }),
}));
import { auth } from '@/lib/auth';
import { confirmPayment, verifyWebhookSignature } from '@/lib/stripe';
import { applyStripePaymentTransition } from '@/lib/payments/apply-stripe-transition';
import { POST as confirm } from './confirm/route';
import { POST as webhook } from './webhook/route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
let mockSignature = 'fixture';
jest.mock('next/headers', () => ({
  headers: async () => new Headers({ 'stripe-signature': mockSignature }),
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
    const mail = (sendEmail as jest.Mock)
      .mockClear()
      .mockRejectedValueOnce(new Error('offline'));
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
    const { order } = await read();
    const messages = await prisma.userNotification.findMany({
      where: { userId: order.userId },
    });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      category: 'PAYMENT_SUCCESS',
      title: 'Payment received',
      message: expect.stringContaining(order.orderNumber),
    });
    const [row] = messages;
    expect(row.emailState).toBe('FAILED');
    expect(mail).toHaveBeenCalledTimes(1);
    expect(mail.mock.calls[0][0]).toMatchObject({
      subject: row.title,
      text: row.message,
      idempotencyKey: row.id,
    });
    expect(row.message).toMatch(/USD\s*9\.00/);
    expect(await deliverMessage('other', row.id, true)).toBeNull();
    await prisma.userProfile.create({
      data: { userId: order.userId, notificationLocale: 'zh-CN' },
    });
    const retries = await Promise.all([
      deliverMessage(order.id, row.id, true),
      deliverMessage(order.id, row.id, true),
    ]);
    expect(retries.sort()).toEqual(['SENT', null]);
    expect(mail).toHaveBeenCalledTimes(2);
    expect(mail.mock.calls[1][0]).toEqual(mail.mock.calls[0][0]);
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
  it('checks local SDK signatures and replays a valid event once without a live channel or consent', async () => {
    const { id, read } = await fixture();
    const payment = await read();
    const body = {
      type: 'payment_intent.succeeded',
      created: 1710000000,
      data: {
        object: {
          id,
          status: 'succeeded',
          amount: 900,
          amount_received: 900,
          currency: 'usd',
          metadata: { orderId: payment.orderId },
        },
      },
    };
    const secret = randomUUID();
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    process.env.STRIPE_SECRET_KEY = 'offline-only';
    const actual =
      jest.requireActual<typeof import('@/lib/stripe')>('@/lib/stripe');
    const verify = verifyWebhookSignature as jest.Mock;
    try {
      mockSignature = actual.stripe!.webhooks.generateTestHeaderString({
        payload: JSON.stringify(body),
        secret,
      });
      verify.mockImplementation(actual.verifyWebhookSignature);
      const events = await prisma.shoppingEvent.count();
      expect((await webhook(post({ ...body, created: 1 }))).status).toBe(400);
      expect((await read()).status).toBe('PENDING');
      for (let attempt = 0; attempt < 2; attempt++)
        expect((await webhook(post(body))).status).toBe(200);
      expect(await read()).toMatchObject({
        status: 'COMPLETED',
        order: {
          couponRedemption: { coupon: { usageCount: 1 } },
          items: [{ reservationStatus: 'COMMITTED' }],
        },
      });
      expect(await prisma.shoppingEvent.count()).toBe(events);
    } finally {
      verify.mockReset();
      mockSignature = 'fixture';
      delete process.env.STRIPE_SECRET_KEY;
      process.env.STRIPE_WEBHOOK_SECRET = 'test-only';
    }
  });
});
