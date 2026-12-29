/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { applyStripePaymentTransition } from '@/lib/payments/apply-stripe-transition';
import { toStripeMinorUnits } from '@/lib/payments/stripe-transition';
import { PATCH as updateProduct } from '../products/[id]/route';
jest.mock('@/lib/server/revalidate', () => ({ revalidateProductPages: jest.fn() }));
import { POST } from './route';

jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
const integration = process.env.YOYO_RESERVE_TEST === '1' ? describe : describe.skip;

integration('order line reservations on disposable PostgreSQL', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_reserve_test') throw Error('Isolated database required');
  });
  afterAll(() => prisma.$disconnect());
  async function customer() {
    const key = randomUUID();
    const user = await prisma.user.create({ data: { email: `${key}@example.invalid` } });
    const address = await prisma.address.create({ data: {
      firstName: 'Test', lastName: 'Shop', addressLine1: 'Test', userId: user.id,
      country: key.toUpperCase(), phone: '2025550100', city: 'Test', state: 'Test', postalCode: '00000',
    } });
    await prisma.marketConfig.create({ data: { countryCode: address.country, countryName: 'Test', currency: 'USD', taxRate: 0, dutyRate: 0, insuranceRate: 0, quoteTtlSeconds: 300, shippingZones: { create: { code: key, name: 'Test', baseFee: 0 } } } });
    return { user, address };
  }
  async function sku(quantity: number, trackInventory = true, allowOutOfStock = false) {
    const key = randomUUID();
    return prisma.product.create({ data: {
      sku: key, slug: key, name: 'Test', price: 10, currency: 'USD', status: 'PUBLISHED', trackInventory, allowOutOfStock,
      category: { create: { name: key, slug: key } }, inventory: { create: { quantity } },
    }, include: { inventory: true } });
  }
  const line = (product: { id: string }, variantId?: string) => ({ productId: product.id, variantId, quantity: 1, unitPrice: 10 });
  const create = async (buyer: Awaited<ReturnType<typeof customer>>, ...items: ReturnType<typeof line>[]) => {
    await prisma.cartItem.deleteMany({ where: { userId: buyer.user.id } });
    await prisma.cartItem.createMany({ data: items.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity, userId: buyer.user.id })), skipDuplicates: true });
    const submit = (quoteId?: string) => {
      (auth as jest.Mock).mockResolvedValueOnce({ user: buyer.user });
      return POST(new NextRequest('http://localhost/api/orders', { method: 'POST', body: JSON.stringify({
        quoteId, items, shippingAddressId: buyer.address.id, shippingAddress: { ...buyer.address, email: buyer.user.email }, paymentMethod: 'CREDIT_CARD',
      }) }));
    };
    const first = await submit();
    const { quote } = await first.clone().json();
    return quote ? submit(quote.id) : first;
  };
  const inventory = (id: string) => prisma.inventory.findUniqueOrThrow({ where: { id } });
  async function payment(response: Response) {
    expect(response.status).toBe(201);
    const { data: order } = await response.json();
    const paymentIntentId = randomUUID();
    const record = await prisma.payment.create({ data: {
      orderId: order.id, paymentMethod: 'CREDIT_CARD', amount: order.totalAmount, currency: 'USD',
      provider: 'stripe', providerTransactionId: paymentIntentId,
    } });
    const apply = (stripeStatus = 'succeeded') => prisma.$transaction(tx => applyStripePaymentTransition(tx, {
      paymentIntentId, eventType: `payment_intent.${stripeStatus}`, stripeStatus, stripeCurrency: 'usd',
      receivedMinor: toStripeMinorUnits(Number(record.amount), record.currency),
      stripeAmountInMinorUnits: toStripeMinorUnits(Number(record.amount), record.currency),
    }), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return { apply, record, lines: () => prisma.orderItem.findMany({ where: { orderId: order.id } }) };
  }

  async function couponBuyer(code: string) {
    const { user, address } = await customer();
    const product = await sku(3);
    await prisma.cartItem.create({
      data: { productId: product.id, userId: user.id, quantity: 1 },
    });
    const send = (quoteId?: string) => {
      (auth as jest.Mock).mockResolvedValueOnce({ user });
      return POST(
        new NextRequest('http://localhost/api/orders', {
          method: 'POST',
          body: JSON.stringify({
            quoteId,
            items: [line(product)],
            shippingAddress: { ...address, email: user.email },
            paymentMethod: 'CREDIT_CARD',
            couponCode: code,
          }),
        }),
      );
    };
    const { quote } = await (await send()).json();
    return {
      send: () => send(quote.id),
      inventory: () => inventory(product.inventory!.id),
    };
  }
  async function limited() {
    const code = randomUUID().toUpperCase();
    await prisma.coupon.create({
      data: {
        code,
        name: code,
        type: 'FIXED_AMOUNT',
        value: 1,
        usageLimit: 2,
        usageCount: 1,
      },
    });
    return {
      code,
      read: () => prisma.coupon.findUniqueOrThrow({ where: { code } }),
    };
  }
  it('grants the last slot to one order, including replay of the same confirmation', async () => {
    const { code, read } = await limited();
    const a = await couponBuyer(code);
    const b = await couponBuyer(code);
    const replies = await Promise.all([a.send(), a.send(), b.send()]);
    expect(replies.filter(r => r.status === 201)).toHaveLength(1);
    const winner = replies.find(r => r.status === 201)!;
    const buyer = winner === replies[2] ? b : a;
    const repeat = await buyer.send();
    expect(repeat.status).toBe(200);
    expect((await repeat.json()).data.id).toBe(
      (await winner.clone().json()).data.id,
    );
    expect(
      (await a.inventory()).reservedQuantity +
        (await b.inventory()).reservedQuantity,
    ).toBe(1);
    expect(await prisma.order.count({ where: { couponCode: code } })).toBe(1);
    const sale = await payment(winner);
    const hold = () =>
      prisma.couponRedemption.findUniqueOrThrow({
        where: { orderId: sale.record.orderId },
      });
    await sale.apply('processing');
    expect((await hold()).status).toBe('HELD');
    expect((await read()).usageCount).toBe(1);
    await sale.apply();
    await sale.apply();
    expect((await hold()).status).toBe('REDEEMED');
    expect((await read()).usageCount).toBe(2);
  });
  it('rolls back holds with failed writes, releases once on cancellation and pauses safely', async () => {
    const { code, read } = await limited();
    const a = await couponBuyer(code);
    const b = await couponBuyer(code);
    process.env.PAUSE_COUPON_HOLDS = '1';
    try {
      expect((await a.send()).status).toBe(409);
    } finally {
      delete process.env.PAUSE_COUPON_HOLDS;
    }
    await prisma.$executeRawUnsafe(
      `ALTER TABLE order_items ADD CONSTRAINT test_reject_coupon_line CHECK(false) NOT VALID`,
    );
    try {
      expect((await a.send()).ok).toBe(false);
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE order_items DROP CONSTRAINT test_reject_coupon_line',
      );
    }
    expect((await a.inventory()).reservedQuantity).toBe(0);
    const sale = await payment(await b.send());
    await sale.apply('canceled');
    await sale.apply('canceled');
    expect((await read()).usageCount).toBe(1);
    expect((await a.send()).status).toBe(201);
  });
  it('never backfills or increments legacy coupon counters without a hold', async () => {
    const { code, read } = await limited();
    const sale = await payment(
      await create(await customer(), line(await sku(2))),
    );
    await prisma.order.update({
      where: { id: sale.record.orderId },
      data: { couponCode: code, checkoutAttemptId: null },
    });
    await sale.apply();
    expect((await read()).usageCount).toBe(1);
  });

  it('uses the original holds after the catalog flags change', async () => {
    const buyer = await customer();
    const [stock, preorder, digital] = await Promise.all([sku(2), sku(0, true, true), sku(0, false)]);
    const sale = await payment(await create(buyer, line(stock), line(preorder), line(digital)));
    expect(await sale.lines()).toEqual(expect.arrayContaining([
      expect.objectContaining({ productId: stock.id, reservationStatus: 'HELD', reservedUnits: 1, reservationInventoryId: stock.inventory!.id }),
      ...[preorder, digital].map(p => expect.objectContaining({ productId: p.id, reservationStatus: 'NONE', reservedUnits: 0 })),
    ]));
    (auth as jest.Mock).mockResolvedValue({ user: { ...buyer.user, role: 'ADMIN' } });
    const response = await updateProduct(new NextRequest('http://localhost/api/products/' + stock.id, {
      method: 'PATCH', body: JSON.stringify({ trackInventory: false }),
    }), { params: Promise.resolve({ id: stock.id }) });
    expect((await response.json()).data.trackInventory).toBe(false);
    expect(await inventory(stock.inventory!.id)).toMatchObject({ reservedQuantity: 1 });
    await prisma.product.updateMany({ where: { id: { in: [digital.id, preorder.id] } }, data: { trackInventory: true, allowOutOfStock: false } });
    await sale.apply();
    expect((await sale.apply()).firstApplied).toBe(false);
    expect(await inventory(stock.inventory!.id)).toMatchObject({ quantity: 1, reservedQuantity: 0 });
    expect(await sale.lines()).toContainEqual(expect.objectContaining({ productId: stock.id, reservationStatus: 'COMMITTED' }));
  });

  it('commits and releases only the correct variant holds, once', async () => {
    const buyer = await customer();
    const product = await sku(9);
    const variant = await prisma.productVariant.create({ data: {
      productId: product.id, price: 10, sku: randomUUID(), name: 'A', inventory: { create: { quantity: 3 } },
    }, include: { inventory: true } });
    const item = line(product, variant.id);
    const paid = await payment(await create(buyer, item));
    const cancelled = await payment(await create(buyer, item));
    await paid.apply();
    await paid.apply();
    expect(await inventory(variant.inventory!.id)).toMatchObject({ quantity: 2, reservedQuantity: 1 });
    await prisma.order.update({ where: { id: cancelled.record.orderId }, data: { status: 'CANCELLED' } });
    await cancelled.apply('canceled');
    await cancelled.apply('canceled');
    expect(await inventory(variant.inventory!.id)).toMatchObject({ quantity: 2, reservedQuantity: 0 });
    expect(await inventory(product.inventory!.id)).toMatchObject({ quantity: 9, reservedQuantity: 0 });
    expect((await cancelled.lines())[0]).toMatchObject({ reservationStatus: 'RELEASED' });
  });

  it('settles one concurrent payment once, including a serialization retry', async () => {
    const buyer = await customer();
    const product = await sku(2);
    const sale = await payment(await create(buyer, line(product)));
    const apply = () => sale.apply().catch(error => {
      if (error.code !== 'P2034') throw error;
      return sale.apply();
    });
    const results = await Promise.all([apply(), apply()]);
    expect(results.filter(r => r.firstApplied)).toHaveLength(1);
    expect(await inventory(product.inventory!.id)).toMatchObject({ quantity: 1, reservedQuantity: 0 });
    expect((await sale.lines())[0].reservationStatus).toBe('COMMITTED');
  });

  it('does not guess historical holds or partially commit on a missing hold', async () => {
    const buyer = await customer();
    const [a, b] = await Promise.all([sku(1), sku(1)]);
    const sale = await payment(await create(buyer, line(a), line(b)));
    await prisma.inventory.update({ where: { id: b.inventory!.id }, data: { reservedQuantity: 0 } });
    await expect(sale.apply()).rejects.toMatchObject({ code: 'INVENTORY_CONFLICT' });
    expect((await sale.lines()).map(row => row.reservationStatus)).toEqual(['HELD', 'HELD']);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: sale.record.orderId } })).status).toBe('PENDING');
    expect(await inventory(a.inventory!.id)).toMatchObject({ quantity: 1, reservedQuantity: 1 });
    await prisma.inventory.update({ where: { id: b.inventory!.id }, data: { reservedQuantity: 1 } });
    await prisma.orderItem.updateMany({ where: { orderId: sale.record.orderId }, data: {
      reservationStatus: null, reservedUnits: null, reservationInventoryId: null,
    } });
    await expect(sale.apply()).rejects.toMatchObject({ code: 'RESERVATION_REVIEW_REQUIRED' });
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: sale.record.id } })).toMatchObject({ status: 'PENDING' });
    expect(await inventory(b.inventory!.id)).toMatchObject({ quantity: 1, reservedQuantity: 1 });
  });

  it('surfaces serialization failures as retriable conflicts without a partial order', async () => {
    const buyer = await customer();
    const product = await sku(1);
    const transaction = jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('serialization failure', { code: 'P2034', clientVersion: Prisma.prismaVersion.client }),
    );
    try {
      const result = await create(buyer, line(product));
      expect(result.status).toBe(409);
      expect(await result.json()).toMatchObject({ error: 'TRANSACTION_CONFLICT', message: expect.stringContaining('重试') });
      expect(await prisma.order.count({ where: { userId: buyer.user.id } })).toBe(0);
      expect(await inventory(product.inventory!.id)).toMatchObject({ quantity: 1, reservedQuantity: 0 });
    } finally {
      transaction.mockRestore();
    }
  });

  it('rolls back the first line on a later shortage and awards the last unit to at most one buyer', async () => {
    const [one, two, product] = await Promise.all([customer(), customer(), sku(1)]);
    const item = line(product);
    expect((await create(one, item, item)).status).toBe(409);
    expect(await inventory(product.inventory!.id)).toMatchObject({ reservedQuantity: 0 });
    const results = await Promise.all([create(one, item), create(two, item)]);
    expect(results.filter(r => r.ok)).toHaveLength(1);
    expect((await results.find(r => !r.ok)!.json()).error).toMatch(/^(TRANSACTION_CONFLICT|INSUFFICIENT_STOCK)$/);
    expect(await prisma.order.count({ where: { userId: { in: [one.user.id, two.user.id] } } })).toBe(1);
    expect(await inventory(product.inventory!.id)).toMatchObject({ quantity: 1, reservedQuantity: 1 });
  });
});
