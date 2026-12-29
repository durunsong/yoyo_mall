/** @jest-environment node */
import { NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { POST } from './create-intent/route';
import { createPaymentIntent, confirmPayment, stripe } from '@/lib/stripe';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/stripe', () => ({
  stripe: { paymentIntents: { search: jest.fn() } },
  createPaymentIntent: jest.fn(),
  confirmPayment: jest.fn(),
  getOrCreateStripeCustomer: async () => ({
    success: true,
    data: { id: 'test' },
  }),
}));
const suite = process.env.YOYO_ATTEMPT_TEST === '1' ? describe : describe.skip;
suite(
  'Stripe initialization with an isolated ledger and transport double',
  () => {
    beforeAll(() => {
      const db = new URL(process.env.DATABASE_URL!);
      if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_attempt_test')
        throw Error('Test DB only');
    });
    afterAll(() => prisma.$disconnect());
    async function fixture() {
      jest.clearAllMocks();
      const user = await prisma.user.create({
        data: { email: randomUUID() + '@example.invalid' },
      });
      (auth as jest.Mock).mockResolvedValue({ user });
      const order = await prisma.order.create({
        data: {
          orderNumber: randomUUID(),
          userId: user.id,
          subtotal: 10,
          totalAmount: 10,
        },
      });
      const id = 'pi_' + randomUUID();
      const metadata = { userId: user.id, orderId: order.id };
      const intent = {
        id,
        metadata,
        amount: 1000,
        currency: 'usd',
        status: 'requires_payment_method',
        clientSecret: 'test-only',
      };
      const create = createPaymentIntent as jest.Mock;
      create.mockResolvedValue({
        success: true,
        data: { ...intent, paymentIntentId: id },
      });
      (confirmPayment as jest.Mock).mockResolvedValue({
        success: true,
        data: intent,
      });
      const search = stripe!.paymentIntents.search as jest.Mock;
      search.mockResolvedValue({
        data: [{ ...intent, client_secret: intent.clientSecret }],
        has_more: false,
      });
      const send = async () =>
        POST(
          new NextRequest(
            'http://localhost/api/payments/stripe/create-intent',
            { method: 'POST', body: JSON.stringify({ orderId: order.id }) },
          ),
        );
      const rows = () =>
        prisma.payment.findMany({ where: { orderId: order.id } });
      return { send, create, search, rows, id, order };
    }
    it('only one caller initiates Stripe and subsequent retries recover the same transaction', async () => {
      const { send, create, rows, order } = await fixture();
      await Promise.all([send(), send(), send()]);
      expect((await send()).ok).toBe(true);
      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ idempotencyKey: 'order:' + order.id }),
      );
      expect(await rows()).toHaveLength(1);
    });
    it('does not create again after a timeout, even while provider search is inconclusive', async () => {
      const { send, create, search, rows } = await fixture();
      create.mockResolvedValueOnce({ success: false });
      expect((await send()).ok).toBe(false);
      search.mockResolvedValueOnce({ data: [], has_more: false });
      expect((await send()).status).toBe(409);
      expect((await send()).ok).toBe(true);
      expect(create).toHaveBeenCalledTimes(1);
      expect(await rows()).toHaveLength(1);
    });
    it('repairs a failed local registration after channel acceptance without another charge', async () => {
      const { send, create, rows } = await fixture();
      await prisma.$executeRawUnsafe(
        'ALTER TABLE payments ADD CONSTRAINT test_reject_payment CHECK (false) NOT VALID',
      );
      try {
        expect((await send()).ok).toBe(false);
      } finally {
        await prisma.$executeRawUnsafe(
          'ALTER TABLE payments DROP CONSTRAINT test_reject_payment',
        );
      }
      expect((await send()).ok).toBe(true);
      expect(create).toHaveBeenCalledTimes(1);
      expect(await rows()).toHaveLength(1);
    });
    it('legacy duplicates stay untouched; pause only blocks new writes', async () => {
      const { send, order, id, create, rows } = await fixture();
      process.env.PAUSE_CHECKOUT_ATTEMPTS = '1';
      try {
        expect((await send()).status).toBe(503);
        const data = {
          orderId: order.id,
          provider: 'stripe',
          providerTransactionId: id,
          paymentMethod: 'CREDIT_CARD' as const,
          amount: 10,
          currency: 'USD',
        };
        await prisma.payment.create({ data });
        expect((await send()).ok).toBe(true);
        await prisma.payment.create({ data });
        expect((await send()).status).toBe(409);
        expect(create).not.toHaveBeenCalled();
        expect(await rows()).toHaveLength(2);
      } finally {
        delete process.env.PAUSE_CHECKOUT_ATTEMPTS;
      }
    });
  },
);
