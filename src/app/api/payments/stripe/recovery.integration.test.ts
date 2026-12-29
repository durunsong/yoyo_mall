/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { confirmPayment } from '@/lib/stripe';
import { POST } from './result/route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/stripe', () => ({ confirmPayment: jest.fn() }));
const suite = process.env.YOYO_RECOVERY_TEST === '1' ? describe : describe.skip;
suite('checkout return', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_recovery_test')
      throw Error('test only');
  });
  afterAll(() => prisma.$disconnect());
  async function seed(legacy = false) {
    const id = randomUUID();
    const user = await prisma.user.create({
      data: { email: id + '@example.invalid' },
    });
    (auth as jest.Mock).mockResolvedValue({ user });
    const product = await prisma.product.create({
      data: {
        name: id,
        price: 20,
        sku: id,
        slug: id,
        category: { create: { slug: id, name: id } },
      },
    });
    const line = await prisma.cartItem.create({
      data: { userId: user.id, productId: product.id, quantity: 3 },
    });
    const order = await prisma.order.create({
      data: {
        userId: user.id,
        orderNumber: id,
        subtotal: 20,
        totalAmount: 20,
        items: {
          create: {
            sourceCartItemId: legacy ? null : line.id,
            productId: product.id,
            productSnapshot: {},
            quantity: 1,
            unitPrice: 20,
            totalPrice: 20,
            reservationStatus: 'NONE',
            reservedUnits: 0,
          },
        },
        payments: {
          create: {
            provider: 'stripe',
            providerTransactionId: id,
            paymentMethod: 'CREDIT_CARD',
            currency: 'USD',
            amount: 20,
          },
        },
      },
    });
    const check = () =>
      POST(
        new NextRequest('http://localhost/api', {
          method: 'POST',
          body: JSON.stringify({ orderId: order.id }),
        }),
      );
    const status = (status: string) =>
      (confirmPayment as jest.Mock).mockResolvedValue({
        success: true,
        data: {
          id,
          status,
          currency: 'usd',
          amount: 2000,
          amount_received: 2000,
        },
      });
    status('succeeded');
    const read = () => prisma.cartItem.findMany({ where: { userId: user.id } });
    return { status, check, read, line, order };
  }
  it('shows processing before success; recovery of failed cleanup cannot repeat payment or consume another tab addition', async () => {
    const { check, status, read } = await seed();
    status('processing');
    expect((await (await check()).json()).state).toBe('PROCESSING');
    expect((await read())[0].quantity).toBe(3);
    status('succeeded');
    await prisma.$executeRawUnsafe(
      'ALTER TABLE cart_items ADD CONSTRAINT fail_clean CHECK(false) NOT VALID',
    );
    try {
      expect(await (await check()).json()).toMatchObject({
        state: 'PAID',
        cleanup: 'RETRY',
      });
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE cart_items DROP CONSTRAINT fail_clean',
      );
    }
    const count = (confirmPayment as jest.Mock).mock.calls.length;
    await Promise.all([check(), check()]);
    expect((await read())[0].quantity).toBe(2);
    expect((confirmPayment as jest.Mock).mock.calls.length).toBe(count);
  });
  it('does not touch replaced or historical lines and permits disabling cleanup', async () => {
    const a = await seed();
    await prisma.cartItem.delete({ where: { id: a.line.id } });
    await prisma.cartItem.create({
      data: { userId: a.line.userId, productId: a.line.productId, quantity: 2 },
    });
    await a.check();
    expect((await a.read())[0].quantity).toBe(2);
    const b = await seed(true);
    expect((await (await b.check()).json()).cleanup).toBe('REVIEW');
    expect((await b.read())[0].quantity).toBe(3);
    const c = await seed();
    process.env.PAUSE_CART_CLEANUP = '1';
    try {
      expect((await (await c.check()).json()).state).toBe('PAID');
      expect((await c.read())[0].quantity).toBe(3);
    } finally {
      delete process.env.PAUSE_CART_CLEANUP;
    }
  });
  it('rejects expired and unrelated sessions', async () => {
    const { check } = await seed();
    (auth as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ user: { id: 'other' } });
    expect((await check()).status).toBe(401);
    expect((await check()).status).toBe(404);
  });
});
