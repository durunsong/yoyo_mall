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
  it('keeps the approved pre-discount basis and version around the inclusive threshold', async () => {
    const { key, send, untouched } = await fixture();
    const where = { countryCode: key };
    await prisma.coupon.create({
      data: { name: key, code: key, type: 'FIXED_AMOUNT', value: 7 },
    });
    for (const [dutyThreshold, duty] of [
      [101, 0],
      [100, 0],
      [99, 5],
    ]) {
      await prisma.marketConfig.update({ where, data: { dutyThreshold } });
      const { quote } = await send({ couponCode: key });
      expect(quote).toMatchObject({
        tax: 8,
        insurance: 1,
        discount: 7,
        duty,
        total: 102 + duty,
        policy: {
          basis: 'SUBTOTAL',
          revision: 0,
          currency: 'USD',
          precision: 2,
          threshold: String(dutyThreshold),
        },
      });
    }
    await untouched();
  });
  it('checks the selected lane before confirmation and preserves the paid components after changes', async () => {
    const { key, body, send, product, untouched } = await fixture();
    const zone = await prisma.shippingZone.update({
      where: { code: key },
      data: {
        feeCurrency: 'USD',
        laneRevision: 1,
        perKgFee: 5,
        fuelSurcharge: 2,
        postalRequired: true,
        freeShippingThreshold: 101,
      },
    });
    await prisma.marketConfig.update({
      where: { id: zone.marketId! },
      data: { requiresPostalCode: false },
    });
    expect(
      await send({
        shippingAddress: { ...body.shippingAddress, postalCode: '' },
      }),
    ).toMatchObject({ error: 'INVALID_SHIPPING', field: 'postalCode' });
    const first = (await send()).quote;
    expect(first).toMatchObject({
      shipping: 7,
      lane: { base: 4, byWeight: 1, fuel: 2, waived: false, revision: 1 },
    });
    await prisma.shippingZone.update({
      where: { code: key },
      data: { restrictedCategories: [product.categoryId] },
    });
    expect(await send({ quoteId: first.id })).toMatchObject({
      error: 'INVALID_SHIPPING',
      reason: 'RESTRICTED',
    });
    await prisma.shippingZone.update({
      where: { code: key },
      data: {
        restrictedCategories: [],
        laneRevision: 2,
        freeShippingThreshold: 100,
      },
    });
    await prisma.product.update({
      where: { id: product.id },
      data: { weight: null },
    });
    expect(await send()).toMatchObject({
      error: 'INVALID_SHIPPING',
      reason: 'WEIGHT_REQUIRED',
    });
    await untouched();
    await prisma.product.update({
      where: { id: product.id },
      data: { weight: 0.1 },
    });
    const changed = await send({ quoteId: first.id });
    expect(changed).toMatchObject({
      error: 'QUOTE_CHANGED',
      quote: { shipping: 0, lane: { waived: true, revision: 2 } },
    });
    const order = await send({ quoteId: changed.quote.id });
    await prisma.shippingZone.update({
      where: { code: key },
      data: { enabled: false, baseFee: 88 },
    });
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.data.id } }))
        .laneSnapshot,
    ).toMatchObject({ code: key, base: 4, waived: true, revision: 2 });
  });
  it('reconfirms equal amounts after a currency or rate revision and freezes one reviewed purchase', async () => {
    const { key, product, send, untouched, line } = await fixture();
    const market = await prisma.marketConfig.update({
      where: { countryCode: key },
      data: { allowedCurrencies: ['USD', 'EUR'] },
    });
    const publish = (revision: number) =>
      prisma.rateVersion.create({
        data: {
          pair: 'EUR/USD',
          revision,
          base: 'USD',
          target: 'EUR',
          rate: 1,
          precision: 2,
          adjustment: 0,
          rounding: 'HALF_UP',
          reversible: false,
          startsAt: new Date(Date.now() - 1000),
          endsAt: new Date(Date.now() + 60000),
          source: 'fixture',
          operator: 'test',
        },
      });
    await publish(1);
    const { quote: usd } = await send({ currency: 'USD' });
    const eur = { currency: 'EUR' };
    // Non-zero USD fees must not acquire EUR labels, even if waived at this subtotal.
    expect((await send({ ...eur, quoteId: usd.id })).status).toBe(400);
    await prisma.shippingZone.update({
      where: { code: key },
      data: { baseFee: 0, freeShippingThreshold: null },
    });
    const current = (await send({ currency: 'USD' })).quote;
    expect(await send({ ...eur, quoteId: current.id })).toMatchObject({
      status: 409,
      error: 'QUOTE_CHANGED',
      quote: { total: current.total, currency: 'EUR' },
    });
    const coupon = await prisma.coupon.create({
      data: {
        code: key,
        name: key,
        type: 'FIXED_AMOUNT',
        value: 4,
        usageLimit: 1,
        marketId: market.id,
        currency: 'EUR',
      },
    });
    const selection = { ...eur, couponCode: coupon.code };
    const first = (await send(selection)).quote;
    const rate = await publish(2);
    const changed = await send({ ...selection, quoteId: first.id });
    expect(changed).toMatchObject({
      status: 409,
      error: 'QUOTE_CHANGED',
      quote: { total: 110, currency: 'EUR' },
    });
    await untouched();
    expect(
      await prisma.couponRedemption.count({ where: { couponId: coupon.id } }),
    ).toBe(0);
    const submit = () => send({ ...selection, quoteId: changed.quote.id });
    const copies = await Promise.all([submit(), submit()]);
    const id = copies[0].data.id;
    expect(copies[1].data.id).toBe(id);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id },
      include: { items: true },
    });
    expect(order).toMatchObject({ marketId: market.id, currency: 'EUR' });
    expect(order.items[0].productSnapshot).toMatchObject({
      price: 50,
      currency: 'EUR',
      pricing: {
        marketId: market.id,
        unit: 'product:' + product.id,
        source: 'exchange',
        baseCurrency: 'USD',
        baseAmount: '50',
        versionId: rate.id,
        totals: {
          subtotal: 100,
          tax: 8,
          duty: 5,
          shipping: 0,
          insurance: 1,
          discount: 4,
          total: 110,
          currency: 'EUR',
        },
      },
    });
    expect(await prisma.order.count({ where: { userId: line.userId } })).toBe(
      1,
    );
    expect(
      await prisma.couponRedemption.count({ where: { couponId: coupon.id } }),
    ).toBe(1);
    expect(
      (
        await prisma.inventory.findUniqueOrThrow({
          where: { productId: product.id },
        })
      ).reservedQuantity,
    ).toBe(2);
  });
  it('rejects a different requested currency before quoting a legacy single-currency market', async () => {
    const { send, untouched } = await fixture();
    expect(await send({ currency: 'EUR' })).toMatchObject({
      status: 400,
      error: 'INVALID_CURRENCY',
    });
    await untouched();
    expect((await send({ currency: 'USD' })).quote.currency).toBe('USD');
  });
  it('freezes the same first-visit browser language as the storefront without changing the market', async () => {
    const { send, body } = await fixture();
    const { quote } = await send();
    const response = await POST(
      new NextRequest('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'Accept-Language': 'zh-CN,en;q=0.8' },
        body: JSON.stringify({ ...body, quoteId: quote.id }),
      }),
    );
    expect(response.status).toBe(201);
    const { id } = (await response.json()).data;
    expect(await prisma.order.findUnique({ where: { id } })).toMatchObject({
      transactionLocale: 'zh-CN',
      currency: 'USD',
    });
  });
  it('freezes published copy at confirmation independently of the quote and replay locale', async () => {
    const { send, product, body } = await fixture();
    const { quote } = await send();
    const data = {
      resource: 'product:' + product.id,
      field: 'name',
      locale: 'zh-CN',
      text: '旅行箱',
      published: true,
      sourceVersion: 'fixture',
    };
    await prisma.catalogTranslation.create({ data });
    const response = await POST(
      new NextRequest('http://localhost/api/orders', {
        method: 'POST',
        headers: { cookie: 'locale=zh-CN' },
        body: JSON.stringify({ ...body, quoteId: quote.id }),
      }),
    );
    expect(response.status).toBe(201);
    const { id } = (await response.json()).data;
    await prisma.catalogTranslation.updateMany({
      where: { resource: data.resource },
      data: { text: '换名' },
    });
    expect((await send({ quoteId: quote.id })).data.id).toBe(id);
    expect(
      await prisma.order.findUnique({
        where: { id },
        include: { items: true },
      }),
    ).toMatchObject({
      transactionLocale: 'zh-CN',
      items: [{ productSnapshot: { name: '旅行箱', sku: product.sku } }],
    });
  });
  it('requires an explicit option and snapshots both chosen SKUs and their prices', async () => {
    const { product, send, line, untouched } = await fixture();
    const variants = await Promise.all(
      [40, 60].map(price =>
        prisma.productVariant.create({
          data: {
            productId: product.id,
            name: String(price),
            sku: randomUUID(),
            price,
            inventory: { create: { quantity: 2 } },
          },
        }),
      ),
    );
    expect((await send()).error).toBe('VARIANT_REQUIRED');
    await untouched();
    await prisma.cartItem.delete({ where: { id: line.id } });
    const items = variants.map(v => ({
      productId: product.id,
      variantId: v.id,
      quantity: 1,
    }));
    await prisma.cartItem.createMany({
      data: items.map(item => ({ ...item, userId: line.userId })),
    });
    const { quote } = await send({ items });
    expect(quote.subtotal).toBe(100);
    const order = await send({ items, quoteId: quote.id });
    const rows = await prisma.orderItem.findMany({
      where: { orderId: order.data.id },
      orderBy: { unitPrice: 'asc' },
    });
    expect(rows.map(row => Number(row.unitPrice))).toEqual([40, 60]);
    for (const [i, row] of rows.entries())
      expect(row.productSnapshot).toMatchObject({
        sku: variants[i].sku,
        variant: { id: variants[i].id },
      });
  });
  it('requotes changed freight, rejects expired codes and rechecks a reduced subtotal', async () => {
    const { send, key, line, body, untouched } = await fixture();
    const couponCode = key;
    await prisma.coupon.create({
      data: {
        code: key,
        name: key,
        type: 'FREE_SHIPPING',
        value: 0,
        minimumAmount: 75,
      },
    });
    const { quote } = await send({ couponCode });
    expect(quote.discount).toBe(0);
    await prisma.shippingZone.update({
      where: { code: key },
      data: { freeShippingThreshold: 150 },
    });
    const next = await send({ couponCode, quoteId: quote.id });
    expect(next.quote.discount).toBe(4);
    await prisma.cartItem.update({
      where: { id: line.id },
      data: { quantity: 1 },
    });
    expect(
      (await send({ couponCode, items: [{ ...body.items[0], quantity: 1 }] }))
        .error,
    ).toBe('COUPON_MIN_AMOUNT');
    await prisma.cartItem.update({
      where: { id: line.id },
      data: { quantity: 2 },
    });
    await prisma.coupon.update({
      where: { code: key },
      data: { expiresAt: new Date(0) },
    });
    expect((await send({ couponCode, quoteId: next.quote.id })).error).toBe(
      'INVALID_COUPON',
    );
    await untouched();
  });
  it('replays concurrent two-line purchases; changes must be confirmed again and new purchases remain valid', async () => {
    const { send, line, body, product } = await fixture();
    const second = await prisma.product.create({
      data: {
        name: 'Second',
        sku: randomUUID(),
        slug: randomUUID(),
        price: 10,
        status: 'PUBLISHED',
        categoryId: product.categoryId,
        weight: 0,
        inventory: { create: { quantity: 10 } },
      },
    });
    await prisma.cartItem.create({
      data: { userId: line.userId, productId: second.id, quantity: 1 },
    });
    const items = [...body.items, { productId: second.id, quantity: 1 }];
    const { quote } = await send({ items });
    const input = { items, quoteId: quote.id };
    const copies = await Promise.all([send(input), send(input), send(input)]);
    const id = copies.find(c => c.success)?.data.id;
    expect(id).toBeTruthy();
    for (const copy of copies) expect(copy.data?.id).toBe(id);
    expect(
      (await send({ ...input, items: [...items].reverse() })).data.id,
    ).toBe(id);
    process.env.PAUSE_CHECKOUT_ATTEMPTS = '1';
    try {
      expect((await send(input)).data.id).toBe(id);
      expect((await send({ items })).status).toBe(503);
    } finally {
      delete process.env.PAUSE_CHECKOUT_ATTEMPTS;
    }
    expect(await prisma.order.count({ where: { userId: line.userId } })).toBe(
      1,
    );
    expect(
      (
        await prisma.inventory.findMany({
          where: { productId: { in: [product.id, second.id] } },
        })
      )
        .map(r => r.reservedQuantity)
        .sort(),
    ).toEqual([1, 2]);
    for (const change of [
      { shippingAddress: { ...body.shippingAddress, city: 'Other' } },
      { couponCode: 'other' },
      { items: [items[1]] },
    ])
      expect(await send({ ...input, ...change })).toMatchObject({
        status: 409,
        error: 'ATTEMPT_CHANGED',
      });
    const next = await send({ items });
    const again = await send({ items, quoteId: next.quote.id });
    expect(again.status).toBe(201);
    expect(again.data.id).not.toBe(id);
    (auth as jest.Mock).mockResolvedValue({ user: { id: randomUUID() } });
    expect((await send(input)).data).toBeUndefined();
  });
  it('rolls back attempt, quote consumption and reservations on a failed line write', async () => {
    const { send, untouched } = await fixture();
    const { quote } = await send();
    await prisma.$executeRawUnsafe(
      `ALTER TABLE order_items ADD CONSTRAINT test_reject_items CHECK (false) NOT VALID`,
    );
    try {
      expect((await send({ quoteId: quote.id })).success).toBe(false);
      await untouched();
    } finally {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE order_items DROP CONSTRAINT test_reject_items`,
      );
    }
    expect((await send({ quoteId: quote.id })).status).toBe(201);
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
  it('rechecks market, product and zone eligibility after quoting and before a hold', async () => {
    const { send, key, product, untouched } = await fixture();
    const { quote } = await send();
    for (const data of [
      { salesEnabled: false },
      { salesEnabled: true, restrictedProducts: [product.id] },
      { restrictedProducts: [], restrictedCategories: [product.categoryId] },
    ]) {
      await prisma.marketConfig.update({ where: { countryCode: key }, data });
      expect((await send({ quoteId: quote.id })).status).toBe(400);
      await untouched();
    }
    await prisma.marketConfig.update({
      where: { countryCode: key },
      data: { restrictedCategories: [], allowedCurrencies: ['USD', 'EUR'] },
    });
    expect((await send({ currency: 'EUR' })).status).toBe(400);
    await prisma.shippingZone.update({
      where: { code: key },
      data: { enabled: false },
    });
    expect((await send({ quoteId: quote.id })).status).toBe(400);
    await untouched();
    await prisma.shippingZone.update({
      where: { code: key },
      data: { enabled: true },
    });
    const renewed = (await send({ quoteId: quote.id })).quote;
    expect((await send({ quoteId: renewed.id })).status).toBe(201);
  });
});
