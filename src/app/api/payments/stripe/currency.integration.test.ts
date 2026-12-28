/** @jest-environment node */
import { NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { POST as order } from '@/app/api/orders/route';
import { POST as add, GET as cart } from '@/app/api/cart/route';
import { POST as initialize } from './create-intent/route';
import { POST as confirm } from './confirm/route';
import { POST as webhook } from './webhook/route';
import { POST as refund } from '@/app/api/admin/orders/[id]/refund/route';

jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('next/headers', () => ({ headers: async () => new Headers({ 'stripe-signature': 'test' }) }));
jest.mock('stripe', () => {
  process.env.STRIPE_SECRET_KEY = 'unit-test-only';
  process.env.STRIPE_WEBHOOK_SECRET = 'unit-test-only';
  return jest.fn(() => ({
    customers: { search: async () => ({ data: [{ id: 'customer' }] }) },
    paymentIntents: {
      create: async (input: object) => ({ ...input, id: 'pi_' + mockUser, client_secret: 'test' }),
      retrieve: async () => ({ ...mockIntent, client_secret: 'test' }),
    },
    refunds: { create: async (input: object) => ({ ...input, status: 'succeeded', id: 'refund' }) },
    webhooks: { constructEvent: (body: string) => JSON.parse(body) },
  }));
});

let mockUser: string;
let mockIntent: { id: string; amount: number; currency: string; status: string; created: number };
const post = (body: object) => new NextRequest('http://localhost/api', {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
});

// Disposable PostgreSQL only. Never fall back to a developer's configured DB.
const integration = process.env.YOYO_CURRENCY_TEST === '1' ? describe : describe.skip;
integration('cart → order → payment → refund (PostgreSQL and test Stripe transport)', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_currency_test') throw Error('Use an isolated test database');
  });
  afterAll(() => prisma.$disconnect());

  async function fixture(currency: string, price: number, marketCurrency = currency) {
    const key = randomUUID();
    const user = await prisma.user.create({ data: { email: `${key}@example.invalid` } });
    mockUser = user.id;
    (auth as jest.Mock).mockResolvedValue({ user: { id: user.id, role: 'CUSTOMER' } });
    const address = await prisma.address.create({ data: {
      userId: user.id, country: key.toUpperCase(), firstName: 'Test', lastName: 'Shop',
      addressLine1: 'Test', city: 'Test', state: 'Test', postalCode: '00000',
    } });
    await prisma.marketConfig.create({ data: {
      countryCode: address.country, countryName: 'Test', currency: marketCurrency, taxRate: 0, dutyRate: 0,
      shippingZones: { create: { code: key, name: 'Test', freeShippingThreshold: 1 } },
    } });
    const product = await prisma.product.create({ data: {
      currency, name: 'Test', sku: key, slug: key, status: 'PUBLISHED', price,
      category: { create: { name: 'Test', slug: key } }, inventory: { create: { quantity: 1 } },
    } });
    return { items: [{ productId: product.id, quantity: 1, unitPrice: price }], shippingAddressId: address.id, paymentMethod: 'CREDIT_CARD' };
  }

  it.each([['JPY', 500, 'USD'], ['JPY', 500.5, 'JPY'], ['XYZ', 1, 'XYZ']] as const)(
    'blocks %s %s in %s before reservation', async (currency, price, market) => {
      const body = await fixture(currency, price, market);
      const response = await order(post(body));
      expect(response.status).toBe(400);
      expect(await prisma.order.count({ where: { userId: mockUser } })).toBe(0);
      expect((await prisma.inventory.findUniqueOrThrow({ where: { productId: body.items[0].productId } })).reservedQuantity).toBe(0);
    },
  );

  it.each([['USD', 12.86, 12.99, 1299], ['JPY', 500, 505, 505]] as const)(
    'preserves %s after order creation and rejects mismatched notifications', async (currency, price, total, minor) => {
      const body = await fixture(currency, price);
      expect((await add(post(body.items[0]))).ok).toBe(true);
      const recovered = await (await cart(new NextRequest('http://localhost/api/cart'))).json();
      expect(recovered.data.items[0]).toMatchObject({ price, currency });
      const { data: created } = await (await order(post(body))).json();
      expect(created.currency).toBe(currency);
      expect(Number(created.totalAmount)).toBe(total);
      const { data: payment } = await (await initialize(post({ orderId: created.id }))).json();
      expect(payment).toMatchObject({ amount: total, currency });
      const { paymentId, paymentIntentId } = payment;
      mockIntent = { id: paymentIntentId, amount: minor, currency: currency.toLowerCase(), status: 'succeeded', created: 1 };
      // A cached client secret may refer to a legacy intent charged at 100x.
      const retry = () => initialize(post({ orderId: created.id }));
      mockIntent.amount = minor * 100;
      expect((await retry()).status).toBe(409);
      mockIntent.amount = minor;
      expect((await retry()).ok).toBe(true);
      const send = (type: string, object: object) => webhook(post({ type, data: { object } }));
      const wrong = currency === 'USD' ? 'jpy' : 'usd';
      expect((await send('payment_intent.succeeded', { ...mockIntent, currency: wrong })).ok).toBe(false);
      expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('PENDING');
      const confirmed = await (await confirm(post({ paymentId, paymentIntentId }))).json();
      expect(confirmed.data.payment).toMatchObject({ amount: total, status: 'COMPLETED' });
      expect((await send('payment_intent.succeeded', mockIntent)).ok).toBe(true);
      const charge = { payment_intent: paymentIntentId, amount: minor, currency: wrong, amount_refunded: minor };
      expect((await send('charge.refunded', charge)).ok).toBe(false);
      (auth as jest.Mock).mockResolvedValue({ user: { id: 'operator', role: 'ADMIN' } });
      const params = Promise.resolve({ id: created.id });
      const partial = await (await refund(post({ amount: 1 }), { params })).json();
      expect(partial.data.refundedAmount).toBe(currency === 'JPY' ? 1 : 100);
      const full = await (await refund(post({}), { params })).json();
      expect(full.data).toMatchObject({ fullyRefunded: true, refundedAmount: minor });
      const settled = await prisma.order.findUniqueOrThrow({ where: { id: created.id } });
      expect(settled.currency).toBe(currency);
      expect(settled.status).toBe('REFUNDED');
    },
  );
});
