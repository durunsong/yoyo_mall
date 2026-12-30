/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { stripe, confirmPayment } from '@/lib/stripe';
import { PUT as admin } from '../admin/orders/[id]/route';
import { PUT as general } from './[id]/route';
import { reconcileStripePayment } from '@/lib/payments/apply-stripe-transition';
import { POST as initialize } from '../payments/stripe/create-intent/route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/stripe', () => ({
  stripe: { paymentIntents: { cancel: jest.fn() } },
  confirmPayment: jest.fn(),
}));
const suite =
  process.env.YOYO_CANCELLATION_TEST === '1' ? describe : describe.skip;
suite('manual and timeout cancellation', () => {
  const cancel = stripe!.paymentIntents.cancel as jest.Mock;
  const query = confirmPayment as jest.Mock;
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (
      db.hostname !== '127.0.0.1' ||
      db.pathname !== '/yoyo_cancellation_test'
    )
      throw Error('test only');
  });
  afterAll(() => prisma.$disconnect());
  async function fixture(withPayment = true) {
    jest.clearAllMocks();
    const id = randomUUID();
    const user = await prisma.user.create({
      data: { email: id + '@example.invalid', role: 'ADMIN' },
    });
    (auth as jest.Mock).mockResolvedValue({
      user: { id: user.id, role: 'ADMIN' },
    });
    const p = await prisma.product.create({
      data: {
        sku: id,
        slug: id,
        price: 10,
        name: id,
        category: { create: { name: id, slug: id } },
        inventory: { create: { quantity: 3, reservedQuantity: 2 } },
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
    if (!withPayment)
      await prisma.payment.delete({ where: { id: order.payments[0].id } });
    const intent = {
      id,
      amount: 900,
      amount_received: 900,
      currency: 'usd',
      created: 1,
      status: 'succeeded',
      metadata: { orderId: order.id, userId: user.id },
    };

    const send = (handler = admin) =>
      handler(
        new NextRequest('http://localhost/api', {
          method: 'PUT',
          body: JSON.stringify({ status: 'CANCELLED' }),
        }),
        { params: Promise.resolve({ id: order.id }) },
      );
    const read = () =>
      prisma.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { items: true, couponRedemption: true, payments: true },
      });
    const inventory = () =>
      prisma.inventory.findUniqueOrThrow({ where: { id: p.inventory!.id } });
    const observe = (status: string) =>
      query.mockResolvedValue({
        data: {
          ...intent,
          status,
          amount_received: status === 'succeeded' ? 900 : 0,
        },
      });
    observe('requires_payment_method');
    cancel.mockResolvedValue({
      ...intent,
      status: 'canceled',
      amount_received: 0,
    });
    return { id: order.id, send, read, inventory, observe, intent };
  }
  it('does not start an administrator cancellation without an audit trail', async () => {
    const sample = await fixture(false);
    await prisma.$executeRaw`ALTER TABLE admin_audit ADD CONSTRAINT audit_outage CHECK (result <> 'SUCCEEDED') NOT VALID`;
    try {
      expect((await sample.send()).ok).toBe(false);
      expect(await sample.read()).toMatchObject({
        status: 'PENDING',
        cancellationStartedAt: null,
      });
    } finally {
      await prisma.$executeRaw`ALTER TABLE admin_audit DROP CONSTRAINT audit_outage`;
    }
    expect((await sample.send()).ok).toBe(true);
    expect((await sample.send()).ok).toBe(true);
    expect(
      await prisma.adminAudit.count({
        where: { objectId: (await sample.read()).id, action: 'cancel.claim' },
      }),
    ).toBe(1);
  });
  it('both PUT paths release only this order once, including the no-intent path', async () => {
    const a = await fixture(false);
    expect((await a.send()).ok).toBe(true);
    await a.send(general);
    expect(await a.read()).toMatchObject({
      status: 'CANCELLED',
      couponRedemption: { status: 'RELEASED' },
      items: [{ reservationStatus: 'RELEASED' }],
    });
    expect((await a.inventory()).reservedQuantity).toBe(1);
    expect(query).not.toHaveBeenCalled();
    const b = await fixture();
    expect((await b.send(general)).ok).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect((await b.read()).payments[0].status).toBe('CANCELLED');
  });
  it('never releases processing, collected, unknown, initializing or historical orders', async () => {
    for (const status of [
      'processing',
      'succeeded',
      'unknown',
      'requires_capture',
    ]) {
      const a = await fixture();
      a.observe(status);
      expect((await a.send()).ok).toBe(false);
      expect((await a.read()).items[0].reservationStatus).not.toBe('RELEASED');
      expect(cancel).not.toHaveBeenCalled();
    }
    const b = await fixture(false);
    await prisma.paymentInitialization.create({
      data: { orderId: b.id, provider: 'stripe' },
    });
    expect((await b.send()).ok).toBe(false);
    expect((await b.inventory()).reservedQuantity).toBe(2);
    const c = await fixture(false);
    await prisma.orderItem.updateMany({
      where: { orderId: c.id },
      data: { reservationStatus: null },
    });
    expect((await c.send()).ok).toBe(false);
    expect((await c.read()).status).toBe('PENDING');
  });
  it('rechecks a canceled intent after rollback without issuing a second cancellation', async () => {
    const a = await fixture();
    await prisma.$executeRawUnsafe(
      'ALTER TABLE coupon_redemptions ADD CONSTRAINT fail_release CHECK(false) NOT VALID',
    );
    try {
      expect((await a.send()).ok).toBe(false);
      expect((await a.inventory()).reservedQuantity).toBe(2);
      expect((await a.read()).status).toBe('PENDING');
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE coupon_redemptions DROP CONSTRAINT fail_release',
      );
    }
    a.observe('canceled');
    expect((await a.send()).ok).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect((await a.inventory()).reservedQuantity).toBe(1);
  });
  it('blocks new payment during cancellation; payment winning a race is not released', async () => {
    const a = await fixture();
    query.mockImplementationOnce(async () => {
      const r = await initialize(
        new NextRequest('http://localhost/api', {
          method: 'POST',
          body: JSON.stringify({ orderId: a.id }),
        }),
      );
      expect(r.ok).toBe(false);
      await reconcileStripePayment({
        paymentIntentId: a.intent.id,
        stripeStatus: 'succeeded',
        eventType: 'payment_intent.succeeded',
        stripeAmountInMinorUnits: 900,
        receivedMinor: 900,
        stripeCurrency: 'usd',
      });
      return { data: a.intent };
    });
    expect((await a.send()).ok).toBe(false);
    expect((await a.read()).status).toBe('CONFIRMED');
    expect((await a.read()).items[0].reservationStatus).toBe('COMMITTED');
  });
  it('scans only configured deadlines, skips unexpired, reports errors, reruns and pauses', async () => {
    const { scanExpired, deadline } = await import(
      '@/lib/payments/cancellation'
    );
    const clock = new Date('2026-01-01Z');
    delete process.env.ORDER_TIMEOUT_SECONDS;
    expect(deadline(clock)).toBeNull();
    expect((await scanExpired(clock)).enabled).toBe(false);
    const a = await fixture(false);
    const b = await fixture();
    query.mockResolvedValue({ success: false });
    process.env.ORDER_TIMEOUT_SECONDS = '120';
    try {
      const due = deadline(clock)!;
      expect(+due - +clock).toBe(120000);
      await prisma.order.updateMany({
        where: { id: { in: [a.id, b.id] } },
        data: { cancelAfter: due },
      });
      expect((await scanExpired(clock)).cancelled).toBe(0);
      const [scan] = await Promise.all([scanExpired(due), a.send()]);
      expect(scan.failed).toBeGreaterThan(0);
      expect((await a.inventory()).reservedQuantity).toBe(1);
      expect((await b.read()).cancellationError).toBeTruthy();
      b.observe('canceled');
      expect((await scanExpired(due)).cancelled).toBe(1);
      expect((await scanExpired(due)).cancelled).toBe(0);
    } finally {
      delete process.env.ORDER_TIMEOUT_SECONDS;
    }
  });
});
