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
jest.mock('next/headers', () => ({ headers: async () => new Headers({ 'stripe-signature': 'test' }), cookies: async () => new Map() }));
jest.mock('stripe', () => {
  process.env.STRIPE_SECRET_KEY = 'unit-test-only';
  process.env.STRIPE_WEBHOOK_SECRET = 'unit-test-only';
  return jest.fn(() => ({
    customers: { search: async () => ({ data: [{ id: 'customer' }] }) },
    paymentIntents: {
      create: jest.fn(async (input: object) => ({ ...input, id: 'pi_' + mockUser, client_secret: 'test' })),
      retrieve: async () => ({ ...mockIntent, client_secret: 'test' }),
    },
    refunds: { create: async (input: object) => ({ ...input, currency: mockIntent.currency, status: 'succeeded', id: randomUUID(), created: 1700000000 }) },
    webhooks: { constructEvent: (body: string) => JSON.parse(body) },
  }));
});

let mockUser: string;
let mockIntent: { id: string; amount: number; amount_received: number; currency: string; status: string; created: number };
const post = (body: object) => new NextRequest('http://localhost/api', {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
});

// Disposable PostgreSQL only. Never fall back to a developer's configured DB.
const integration = process.env.YOYO_CURRENCY_TEST === '1' ? describe : describe.skip;
integration('cart → order → payment → refund (PostgreSQL and test Stripe transport)', () => {
  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_currency_test') throw Error('Use an isolated test database');
    await prisma.user.create({ data: { id: 'operator', email: 'operator@example.invalid', role: 'ADMIN' } });
  });
  afterAll(() => prisma.$disconnect());

  async function fixture(currency: string, price: number, marketCurrency = currency) {
    const key = randomUUID();
    const user = await prisma.user.create({ data: { email: `${key}@example.invalid` } });
    mockUser = user.id;
    (auth as jest.Mock).mockResolvedValue({ user: { id: user.id, role: 'CUSTOMER' } });
    const address = await prisma.address.create({ data: {
      userId: user.id, country: key.toUpperCase(), firstName: 'Test', lastName: 'Shop',
      addressLine1: 'Test', phone: '2025550100', city: 'Test', state: 'Test', postalCode: '00000',
    } });
    await prisma.marketConfig.create({ data: {
      countryCode: address.country, countryName: 'Test', currency: marketCurrency, taxRate: 0, dutyRate: 0, insuranceRate: 0.01, quoteTtlSeconds: 300,
      shippingZones: { create: { code: key, name: 'Test', freeShippingThreshold: 1, baseFee: 0 } },
    } });
    const product = await prisma.product.create({ data: {
      currency, name: 'Test', sku: key, slug: key, status: 'PUBLISHED', price,
      category: { create: { name: 'Test', slug: key } }, inventory: { create: { quantity: 1 } },
    } });
    return { items: [{ productId: product.id, quantity: 1, unitPrice: price }], shippingAddressId: address.id, shippingAddress: { ...address, email: user.email }, paymentMethod: 'CREDIT_CARD' };
  }

  it.each([['JPY', 500, 'USD'], ['JPY', 500.5, 'JPY'], ['XYZ', 1, 'XYZ']] as const)(
    'blocks %s %s in %s before reservation', async (currency, price, market) => {
      const body = await fixture(currency, price, market);
      await prisma.cartItem.create({ data: { userId: mockUser, productId: body.items[0].productId, quantity: 1 } });
      const response = await order(post(body));
      expect(response.status).toBe(400);
      expect(await prisma.order.count({ where: { userId: mockUser } })).toBe(0);
      expect((await prisma.inventory.findUniqueOrThrow({ where: { productId: body.items[0].productId } })).reservedQuantity).toBe(0);
    },
  );

  it('rejects fractional yen freight even when two-decimal rounding would hide it', async () => {
    const body = await fixture('JPY', 500);
    await prisma.cartItem.create({ data: { userId: mockUser, productId: body.items[0].productId, quantity: 1 } });
    const product = await prisma.product.update({ where: { id: body.items[0].productId }, data: { weight: 0.1 } });
    await prisma.shippingZone.update({ where: { code: product.sku }, data: {
      freeShippingThreshold: 1000, baseFee: 10, perKgFee: 0.01,
    } });
    const response = await order(post(body));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('INVALID_AMOUNT');
    expect(await prisma.order.count({ where: { userId: mockUser } })).toBe(0);
  });

  it.each([['USD', 12.99, 0.13, 1299], ['JPY', 500, 5, 500], ['EUR', 9.55, 0.1, 955]] as const)(
    'preserves %s after order creation and rejects mismatched notifications', async (currency, price, insurance, minor) => {
      const alternate = currency === 'EUR';
      const body = await fixture(alternate ? 'USD' : currency, alternate ? 12 : price);
      const countryCode = body.shippingAddress.country;
      const market = await prisma.marketConfig.findUniqueOrThrow({ where: { countryCode } });
      if (alternate) {
        await prisma.marketConfig.update({ where: { countryCode }, data: {
          allowedCurrencies: ['USD', 'EUR'],
          shippingZones: { updateMany: { where: {}, data: { freeShippingThreshold: null } } },
        } });
        await prisma.marketPrice.create({ data: {
          marketId: market.id, currency, unit: 'product:' + body.items[0].productId,
          price, enabled: true, revision: 1, operator: 'fixture',
        } });
      }
      expect((await add(post(body.items[0]))).ok).toBe(true);
      const recovered = await (await cart(new NextRequest('http://localhost/api/cart'))).json();
      expect(recovered.data.items[0]).toMatchObject({ price: alternate ? 12 : price, currency: market.currency });
      // Offset the existing insurance with a real coupon, without changing production pricing.
      const couponCode = randomUUID().toUpperCase();
      await prisma.coupon.create({ data: {
        code: couponCode, name: 'Test', type: 'FIXED_AMOUNT', value: insurance,
        ...(alternate ? { marketId: market.id, currency } : {}),
      } });
      const selection = { ...body, couponCode, currency };
      const { quote } = await (await order(post(selection))).json();
      const { data: created } = await (await order(post({ ...selection, quoteId: quote.id }))).json();
      const purchased = await prisma.orderItem.findFirstOrThrow({ where: { orderId: created.id } });
      expect(purchased.sourceCartItemId).toBe(recovered.data.items[0].id);
      const total = price;
      expect(created.currency).toBe(currency);
      expect(Number(created.totalAmount)).toBe(total);
      if (alternate) {
        expect(purchased.productSnapshot).toMatchObject({ pricing: { source: 'override', revision: 1, versionId: null } });
        await prisma.marketConfig.update({ where: { countryCode }, data: { allowedCurrencies: ['USD'] } });
        await prisma.marketPrice.updateMany({ where: { marketId: market.id }, data: { price: 15, revision: 2 } });
        expect((await order(post(selection))).status).toBe(400);
        expect((await (await order(post({ ...selection, quoteId: quote.id }))).json()).data.id).toBe(created.id);
      }
      const { data: payment } = await (await initialize(post({ orderId: created.id, resume: alternate }))).json();
      expect(payment).toMatchObject({ amount: total, currency });
      const { stripe } = await import('@/lib/stripe');
      expect(stripe!.paymentIntents.create).toHaveBeenLastCalledWith(
        expect.objectContaining({ amount: minor, currency: currency.toLowerCase() }), expect.anything(),
      );
      const { paymentId, paymentIntentId } = payment;
      if (!alternate) await prisma.marketConfig.update({ where: { countryCode }, data: { currency: 'EUR' } });
      mockIntent = { id: paymentIntentId, amount: minor, amount_received: minor, currency: currency.toLowerCase(), status: 'succeeded', created: 1 };
      // A cached client secret may refer to a legacy intent charged at 100x.
      const retry = () => initialize(post({ orderId: created.id, resume: alternate }));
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
      expect(await prisma.coupon.findUniqueOrThrow({ where: { code: couponCode } })).toMatchObject({ usageCount: 1 });
      expect(await prisma.couponRedemption.findUniqueOrThrow({ where: { orderId: created.id } })).toMatchObject({ status: 'REDEEMED' });
      const charge = { payment_intent: paymentIntentId, amount: minor, currency: wrong, amount_refunded: minor };
      expect((await send('charge.refunded', charge)).ok).toBe(false);
      (auth as jest.Mock).mockResolvedValue({ user: { id: 'operator', role: 'ADMIN' } });
      const params = Promise.resolve({ id: created.id });
      await prisma.payment.update({ where: { id: paymentId }, data: { currency: wrong } });
      expect((await refund(post({ operationId: randomUUID(), amount: 1 }), { params })).status).toBe(409);
      await prisma.payment.update({ where: { id: paymentId }, data: { currency } });
      const partial = await (await refund(post({ operationId: randomUUID(), amount: 1 }), { params })).json();
      expect(partial.data.refundedAmount).toBe(currency === 'JPY' ? 1 : 100);
      const full = await (await refund(post({ operationId: randomUUID() }), { params })).json();
      expect(full.data).toMatchObject({ fullyRefunded: true, refundedAmount: minor });
      const settled = await prisma.order.findUniqueOrThrow({ where: { id: created.id } });
      const entries = await prisma.refundOperation.findMany({ where: { paymentId } });
      expect(entries.map(entry => entry.currency)).toEqual([currency, currency]);
      expect(entries.reduce((sum, entry) => sum + Number(entry.amountMinor), 0)).toBe(minor);
      expect(settled.currency).toBe(currency);
      expect(Number(settled.totalAmount)).toBe(price);
      expect(settled.status).toBe('REFUNDED');
      expect((await prisma.coupon.findUniqueOrThrow({ where: { code: couponCode } })).usageCount).toBe(1);
      expect((await refund(post({ operationId: randomUUID() }), { params })).status).toBe(409);
    },
  );
});
