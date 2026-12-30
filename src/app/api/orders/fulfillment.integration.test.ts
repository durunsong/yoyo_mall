/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/resend';
import { PUT as admin } from '../admin/orders/[id]/route';
import { PUT as general, GET as detail } from './[id]/route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/resend', () => ({ sendEmail: jest.fn() }));
const suite =
  process.env.YOYO_FULFILLMENT_TEST === '1' ? describe : describe.skip;
suite('fulfillment actions', () => {
  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_fulfillment_test')
      throw Error('test only');
    await prisma.user.create({
      data: { id: 'staff', email: 'staff@example.invalid', role: 'ADMIN' },
    });
  });
  afterAll(() => prisma.$disconnect());
  async function seed(paid = true) {
    const email = randomUUID() + '@example.invalid';
    const order = await prisma.order.create({
      data: {
        user: { create: { email } },
        shippingAddressSnapshot: {
          firstName: 'Test',
          lastName: 'User',
          phone: '2025550100',
          email,
          addressLine1: 'Frozen Road',
          city: 'Test',
          state: 'CA',
          country: 'US',
          postalCode: '90210',
        },
        orderNumber: randomUUID(),
        subtotal: 10,
        totalAmount: 10,
        status: paid ? 'CONFIRMED' : 'PENDING',
        payments: {
          create: {
            amount: 10,
            currency: 'USD',
            provider: 'stripe',
            paymentMethod: 'CREDIT_CARD',
            status: paid ? 'COMPLETED' : 'PENDING',
            receivedMinor: paid ? 1000 : null,
          },
        },
      },
    });
    (auth as jest.Mock).mockResolvedValue({
      user: { id: 'staff', role: 'ADMIN' },
    });
    const params = Promise.resolve({ id: order.id });
    const send = (data: object, handler = admin) =>
      handler(
        new NextRequest('http://localhost/api', {
          method: 'PUT',
          body: JSON.stringify(data),
        }),
        { params },
      );
    const ship = {
      action: 'SHIP',
      operationId: randomUUID(),
      carrier: 'Local',
      trackingNumber: randomUUID(),
      reason: 'packed',
    };
    return { order, params, send, ship };
  }
  it('binds the carrier to the confirmed lane, records late manual events and notifies exactly once', async () => {
    const { order, send, ship } = await seed();
    await prisma.order.update({
      where: { id: order.id },
      data: { laneSnapshot: { code: 'A', carrierCodes: ['UPS'] } },
    });
    expect((await send(ship)).status).toBe(409);
    const valid = { ...ship, carrier: 'UPS' };
    expect((await send(valid)).ok).toBe(true);
    const row = await prisma.shipment.findFirstOrThrow({
      where: { orderId: order.id },
    });
    await prisma.shipment.update({
      where: { id: row.id },
      data: { shippedAt: new Date(Date.now() - 60000) },
    });
    const event = {
      action: 'PROGRESS',
      reason: 'warehouse scan',
      operationId: randomUUID(),
      stage: 'DELAYED',
      occurredAt: new Date(Date.now() - 3000).toISOString(),
      shipmentId: row.id,
    };
    expect(
      (
        await send({
          ...event,
          occurredAt: new Date(Date.now() + 60000).toISOString(),
        })
      ).status,
    ).toBe(409);
    expect(
      (await Promise.all([send(event), send(event)])).every(r => r.ok),
    ).toBe(true);
    expect((await send({ ...event, stage: 'IN_TRANSIT' })).status).toBe(409);
    expect(
      (
        await send({
          ...event,
          operationId: randomUUID(),
          stage: 'DELIVERED',
          occurredAt: new Date(Date.now() - 1000).toISOString(),
        })
      ).ok,
    ).toBe(true);
    expect(
      (await send({ ...event, operationId: randomUUID(), stage: 'IN_TRANSIT' }))
        .ok,
    ).toBe(true);
    expect(
      (await prisma.shipment.findUniqueOrThrow({ where: { id: row.id } }))
        .status,
    ).toBe('DELIVERED');
    expect(
      await prisma.userNotification.count({
        where: { link: '/account/orders/' + order.id },
      }),
    ).toBe(3);
    const cancelled = await seed();
    await prisma.order.update({
      where: { id: cancelled.order.id },
      data: { status: 'CANCELLED' },
    });
    expect((await cancelled.send(cancelled.ship)).status).toBe(409);
  });
  it('shows the owner a two-unit line, accepts one claim once and prevents other buyers or excess quantities', async () => {
    const { order, params } = await seed();
    await prisma.order.update({
      where: { id: order.id },
      data: { status: 'DELIVERED' },
    });
    const item = await prisma.orderItem.create({
      data: {
        orderId: order.id,
        quantity: 2,
        unitPrice: 5,
        totalPrice: 10,
        productSnapshot: { name: 'A' },
      },
    });
    (auth as jest.Mock).mockResolvedValue({ user: { id: order.userId } });
    const read = async () =>
      (
        await (
          await detail(new NextRequest('http://localhost/api'), { params })
        ).json()
      ).data;
    expect(await read()).toMatchObject({ returns: [] });
    const { POST } = await import('./[id]/returns/route');
    const data = {
      id: randomUUID(),
      itemId: item.id,
      quantity: 1,
      kind: 'RETURN',
      reason: 'damaged',
      locale: 'en-US',
      revision: 2,
    };
    const submit = (extra = {}) =>
      POST(
        new NextRequest('http://localhost/api', {
          method: 'POST',
          body: JSON.stringify({ ...data, ...extra }),
        }),
        { params },
      );
    expect((await submit()).status).toBe(409);
    await prisma.serviceRelease.create({
      data: {
        locale: 'en-US',
        slug: 'returns',
        scope: 'store',
        revision: 3,
        approved: ['approved conditions', 'approved steps'],
        publishedVersion: 2,
        source: 'review',
      },
    });
    expect((await Promise.all([submit(), submit()])).every(r => r.ok)).toBe(
      true,
    );
    expect((await submit({ id: randomUUID(), quantity: 2 })).status).toBe(409);
    expect((await read()).returns).toHaveLength(1);
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'another' } });
    expect((await submit()).status).toBe(404);
  });
  it('rejects direct status changes on both paths and accepts note-only writes', async () => {
    const a = await seed();
    for (const h of [admin, general]) {
      for (const status of [
        'SHIPPED',
        'REFUNDED',
        'DELIVERED',
        'CONFIRMED',
        'PROCESSING',
      ])
        expect((await a.send({ status }, h)).status).toBe(409);
      expect((await a.send({ notes: 'test' }, h)).ok).toBe(true);
    }
  });
  it('blocks unpaid, missing address, invalid fields, insufficient role, and refunded orders', async () => {
    const a = await seed(false);
    expect((await a.send(a.ship)).status).toBe(409);
    const b = await seed();
    expect((await b.send({ ...b.ship, carrier: ' ' })).status).toBe(400);
    await prisma.order.update({
      where: { id: b.order.id },
      data: { shippingAddressSnapshot: {} },
    });
    expect((await b.send(b.ship)).status).toBe(409);
    const c = await seed();
    await prisma.order.update({
      where: { id: c.order.id },
      data: { status: 'REFUNDED' },
    });
    expect((await c.send(c.ship)).status).toBe(409);
    (auth as jest.Mock).mockResolvedValue({
      user: { id: 'buyer', role: 'USER' },
    });
    expect((await a.send(a.ship)).status).toBe(403);
  });
  it('commits one shipment before notification, retries failure only, projects tracking to buyer then records delivery', async () => {
    const { send, ship, order, params } = await seed();
    const notify = sendEmail as jest.Mock;
    notify
      .mockReset()
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValue({ success: true });
    expect(
      (
        await send({
          action: 'PREPARE',
          operationId: randomUUID(),
          reason: 'picking',
        })
      ).ok,
    ).toBe(true);
    const pair = await Promise.all([send(ship), send(ship)]);
    expect(pair.every(r => r.ok)).toBe(true);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0][0]).toMatchObject({
      subject: 'Order shipped',
      text: expect.stringContaining(ship.trackingNumber),
    });
    const messages = await prisma.userNotification.findMany({
      where: { userId: order.userId },
    });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      category: 'ORDER_SHIPPED',
      title: 'Order shipped',
    });
    const shipments = await prisma.shipment.findMany({
      where: { orderId: order.id },
    });
    expect(shipments).toHaveLength(1);
    expect(shipments[0]).toMatchObject({
      notification: 'FAILED',
      status: 'SHIPPED',
      trackingNumber: ship.trackingNumber,
    });
    expect((await send({ ...ship, trackingNumber: 'other' })).status).toBe(409);
    const retry = { action: 'NOTIFY', shipmentId: shipments[0].id };
    await Promise.all([send(retry), send(retry)]);
    await send(retry);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(
      (
        await send({
          action: 'DELIVER',
          operationId: randomUUID(),
          reason: 'carrier confirmed',
        })
      ).ok,
    ).toBe(true);
    (auth as jest.Mock).mockResolvedValue({ user: { id: order.userId } });
    const r = await detail(new NextRequest('http://localhost/api'), { params });
    expect((await r.json()).data).toMatchObject({
      status: 'DELIVERED',
      shipments: [{ trackingNumber: ship.trackingNumber, status: 'DELIVERED' }],
    });
  });
  it('uses the buyer choice then the order language then a published fallback, never staff locale', async () => {
    const mail = (sendEmail as jest.Mock)
      .mockReset()
      .mockResolvedValue({ success: true });
    const buyer = await seed();
    const transaction = await seed();
    const disabled = await seed();
    for (const [entry, preference, transactionLocale] of [
      [buyer, 'zh-CN', 'en-US'],
      [transaction, null, 'zh-CN'],
      [disabled, 'zh-CN', 'zh-CN'],
    ] as const) {
      await prisma.userProfile.create({
        data: { userId: entry.order.userId, notificationLocale: preference },
      });
      await prisma.order.update({
        where: { id: entry.order.id },
        data: { transactionLocale },
      });
      if (entry === disabled) {
        const languageDirectory = [
          { code: 'zh-CN', state: 'disabled' },
          { code: 'en-US', state: 'published' },
        ];
        await prisma.systemSettings.upsert({
          where: { id: 'global' },
          create: { defaultLanguage: 'en-US', languageDirectory },
          update: { defaultLanguage: 'en-US', languageDirectory },
        });
      }
      expect((await entry.send(entry.ship)).ok).toBe(true);
      const { email } = await prisma.user.findUniqueOrThrow({
        where: { id: entry.order.userId },
      });
      const sent = mail.mock.calls.at(-1)![0];
      expect(sent).toMatchObject({
        to: email,
        subject: entry === disabled ? 'Order shipped' : '订单已发货',
      });
      for (const field of [
        entry.ship.carrier,
        entry.ship.trackingNumber,
        entry.order.orderNumber,
      ])
        expect(sent.text).toContain(field);
    }
  });
});
