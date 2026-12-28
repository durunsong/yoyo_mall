/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { POST } from './route';

jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
const integration =
  process.env.YOYO_QUOTE_TEST === '1' ? describe : describe.skip;
integration('order review with disposable PostgreSQL', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_quote_test')
      throw Error('Test DB only');
  });
  afterAll(() => prisma.$disconnect());
  async function fixture() {
    const key = randomUUID().toUpperCase();
    const user = await prisma.user.create({
      data: { email: `${key}@example.invalid` },
    });
    (auth as jest.Mock).mockResolvedValue({ user });
    const product = await prisma.product.create({
      data: {
        name: key,
        sku: key,
        slug: key,
        status: 'PUBLISHED',
        price: 50,
        currency: 'USD',
        weight: 0.1,
        category: { create: { name: key, slug: key } },
        inventory: { create: { quantity: 10 } },
      },
    });
    const line = await prisma.cartItem.create({
      data: { userId: user.id, productId: product.id, quantity: 2 },
    });
    const body = {
      items: [{ productId: product.id, quantity: 2, unitPrice: 50 }],
      paymentMethod: 'CREDIT_CARD',
      shippingAddress: {
        firstName: 'Test',
        lastName: 'Buyer',
        addressLine1: 'Street',
        country: key,
        state: 'CA',
        city: 'Test',
        postalCode: '90000',
        phone: '2025550100',
        email: user.email,
      },
    };
    await prisma.marketConfig.create({
      data: {
        countryCode: key,
        countryName: key,
        currency: 'USD',
        taxRate: 0.08,
        dutyRate: 0.05,
        dutyThreshold: 0,
        insuranceRate: 0.01,
        quoteTtlSeconds: 300,
        shippingZones: {
          create: {
            code: key,
            name: key,
            maxWeight: 0.2,
            baseFee: 4,
            freeShippingThreshold: 100,
          },
        },
      },
    });
    const send = async (extra = {}) => {
      const response = await POST(
        new NextRequest('http://localhost/api/orders', {
          method: 'POST',
          body: JSON.stringify({ ...body, ...extra }),
        }),
      );
      return { status: response.status, ...(await response.json()) };
    };
    const untouched = async () => {
      expect(await prisma.order.count({ where: { userId: user.id } })).toBe(0);
      expect(
        (
          await prisma.inventory.findUniqueOrThrow({
            where: { productId: product.id },
          })
        ).reservedQuantity,
      ).toBe(0);
    };
    return { key, body, send, untouched, line, product };
  }
  it('requires an explicit option and snapshots both chosen SKUs and their prices', async () => {
    const { product, send, line, untouched } = await fixture();
    const variants = await Promise.all([40, 60].map(price => prisma.productVariant.create({ data: {
      productId: product.id, name: String(price), sku: randomUUID(), price, inventory: { create: { quantity: 2 } },
    } })));
    expect((await send()).error).toBe('VARIANT_REQUIRED');
    await untouched();
    await prisma.cartItem.delete({ where: { id: line.id } });
    const items = variants.map(v => ({ productId: product.id, variantId: v.id, quantity: 1 }));
    await prisma.cartItem.createMany({ data: items.map(item => ({ ...item, userId: line.userId })) });
    const { quote } = await send({ items });
    expect(quote.subtotal).toBe(100);
    const order = await send({ items, quoteId: quote.id });
    const rows = await prisma.orderItem.findMany({ where: { orderId: order.data.id }, orderBy: { unitPrice: 'asc' } });
    expect(rows.map(row => Number(row.unitPrice))).toEqual([40, 60]);
    for (const [i, row] of rows.entries()) expect(row.productSnapshot).toMatchObject({ sku: variants[i].sku, variant: { id: variants[i].id } });
  });
  it('requires confirmation even at exact free and weight boundaries; does not reprice old orders', async () => {
    const { send, untouched, key } = await fixture();
    const first = await send();
    expect(first).toMatchObject({
      status: 409,
      error: 'QUOTE_REQUIRED',
      quote: {
        subtotal: 100,
        shipping: 0,
        tax: 8,
        duty: 5,
        insurance: 1,
        total: 114,
      },
    });
    await untouched();
    const order = await send({ quoteId: first.quote.id });
    expect(order.status).toBe(201);
    expect(Number(order.data.totalAmount)).toBe(114);
    await prisma.shippingZone.update({
      where: { code: key },
      data: { freeShippingThreshold: 101 },
    });
    expect((await send()).quote).toMatchObject({
      shipping: 4,
      duty: 5,
      total: 118,
    });
    expect(
      Number(
        (await prisma.order.findUniqueOrThrow({ where: { id: order.data.id } }))
          .totalAmount,
      ),
    ).toBe(114);
  });
  it('requires a new confirmation when switching to another valid market and rejects another buyer’s review', async () => {
    const other = await fixture();
    const { send, untouched, body } = await fixture();
    const { quote } = await send();
    await prisma.marketConfig.update({
      where: { countryCode: other.key },
      data: { taxRate: 0.1 },
    });
    const shippingAddress = { ...body.shippingAddress, country: other.key };
    const changed = await send({ shippingAddress, quoteId: quote.id });
    expect(changed).toMatchObject({
      error: 'QUOTE_CHANGED',
      quote: { total: 116, tax: 10 },
    });
    (auth as jest.Mock).mockResolvedValue({ user: { id: other.line.userId } });
    expect((await other.send({ quoteId: changed.quote.id })).error).toBe(
      'QUOTE_CHANGED',
    );
    await other.untouched();
    await untouched();
  });
  it('rejects overweight, missing config, restricted categories and unknown destinations before any hold', async () => {
    const { key, send, body, untouched, product } = await fixture();
    expect(
      (
        await send({
          shippingAddress: { ...body.shippingAddress, country: 'ZZ' },
        })
      ).status,
    ).toBe(400);
    await prisma.shippingZone.update({
      where: { code: key },
      data: { maxWeight: 0.19 },
    });
    expect((await send()).status).toBe(400);
    await prisma.shippingZone.update({
      where: { code: key },
      data: { maxWeight: 1 },
    });
    for (const data of [
      { restrictedCategories: [product.categoryId] },
      { restrictedCategories: [], insuranceRate: null },
    ]) {
      await prisma.marketConfig.update({ where: { countryCode: key }, data });
      expect((await send()).status).toBe(400);
    }
    await untouched();
  });
  it('requotes expiry, price, address, quantity, coupon and shipping changes without side effects', async () => {
    const { key, body, send, untouched, line } = await fixture();
    let { quote } = await send();
    const change = async (extra = {}) => {
      const result = await send({ quoteId: quote.id, ...extra });
      expect(result.error).toBe('QUOTE_CHANGED');
      expect(result.quote.id).not.toBe(quote.id);
      quote = result.quote;
      await untouched();
    };
    await prisma.checkoutQuote.update({
      where: { id: quote.id },
      data: { expiresAt: new Date(0) },
    });
    await change();
    await prisma.product.update({ where: { sku: key }, data: { price: 55 } });
    await change();
    expect(quote.subtotal).toBe(110);
    body.shippingAddress.city = 'Other';
    await change();
    await prisma.cartItem.update({
      where: { id: line.id },
      data: { quantity: 1 },
    });
    expect((await send({ quoteId: quote.id })).error).toBe('CART_CHANGED');
    body.items[0].quantity = 1;
    await change();
    await prisma.coupon.create({
      data: { code: key, type: 'FREE_SHIPPING', value: 0, name: key },
    });
    await change({ couponCode: key });
    expect(quote.discount).toBe(4);
    await prisma.shippingZone.update({
      where: { code: key },
      data: { baseFee: 8 },
    });
    await change({ couponCode: key });
    expect(quote.discount).toBe(8);
  });
});
