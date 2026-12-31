/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/resend';
import { noticeFields } from '@/lib/server/notice-copy';
import { deliverMessage } from '@/lib/server/order-messages';
jest.mock('@/lib/resend', () => ({
  sendEmail: jest.fn().mockResolvedValue({ success: true }),
}));
import { auth } from '@/lib/auth';
import { stripe } from '@/lib/stripe';
import { POST as refund } from '@/app/api/admin/orders/[id]/refund/route';
import { POST as webhook } from './webhook/route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('next/headers', () => ({
  headers: async () => new Headers({ 'stripe-signature': 'test' }),
}));
jest.mock('stripe', () => {
  process.env.STRIPE_SECRET_KEY = 'test-only';
  process.env.STRIPE_WEBHOOK_SECRET = 'test-only';
  return jest.fn(() => ({
    refunds: { create: jest.fn(), list: jest.fn() },
    webhooks: { constructEvent: JSON.parse },
  }));
});
const post = (body: object) =>
  new NextRequest('http://localhost/api', {
    method: 'POST',
    body: JSON.stringify(body),
  });
const suite = process.env.YOYO_REFUND_TEST === '1' ? describe : describe.skip;
suite('refund ledger via admin and webhook', () => {
  const create = stripe!.refunds.create as jest.Mock,
    list = stripe!.refunds.list as jest.Mock;
  const result = (input: object) => ({
    ...input,
    id: randomUUID(),
    currency: 'usd',
    status: 'succeeded',
    created: 1700000000,
  });
  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_refund_test')
      throw Error('local only');
    await prisma.user.create({
      data: { id: 'staff', email: 'staff@example.invalid', role: 'ADMIN' },
    });
  });
  afterAll(() => prisma.$disconnect());
  async function seed() {
    create.mockReset().mockImplementation(async input => result(input));
    list.mockReset().mockResolvedValue({ data: [], has_more: false });
    (auth as jest.Mock).mockResolvedValue({
      user: { id: 'staff', role: 'ADMIN' },
    });
    const pi = randomUUID();
    const order = await prisma.order.create({
      data: {
        orderNumber: pi,
        status: 'CONFIRMED',
        totalAmount: 100,
        subtotal: 100,
        user: { create: { email: pi + '@example.invalid' } },
        payments: {
          create: {
            amount: 100,
            currency: 'USD',
            paidAt: new Date(1600000000000),
            receivedMinor: 10000,
            provider: 'stripe',
            providerTransactionId: pi,
            status: 'COMPLETED',
            paymentMethod: 'CREDIT_CARD',
          },
        },
      },
      include: { payments: true },
    });
    const id = order.payments[0].id;
    const send = (amount?: number, operationId = randomUUID()) =>
      refund(post({ amount, operationId }), {
        params: Promise.resolve({ id: order.id }),
      });
    const notify = (
      object: object,
      created = 1750000000,
      type = 'refund.updated',
    ) => webhook(post({ type, created, data: { object } }));
    const read = () =>
      prisma.payment.findUniqueOrThrow({
        where: { id },
        include: { refunds: true, order: true },
      });
    return { pi, id, send, notify, read };
  }
  it('freezes preferred refund text and original currency independently of later locale withdrawal', async () => {
    const { send, read } = await seed();
    const { order } = await read();
    const target = {
      code: 'ja-JP',
      source: 'en-US',
      state: 'published' as const,
    };
    const languageDirectory = [{ code: 'en-US', state: 'published' }, target];
    const settings = { languageDirectory, defaultLanguage: 'en-US' };
    await prisma.systemSettings.upsert({
      where: { id: 'global' },
      create: { id: 'global', ...settings },
      update: settings,
    });
    await prisma.userProfile.create({
      data: { userId: order.userId, notificationLocale: target.code },
    });
    const rows = await noticeFields(prisma, target, 'notice:refund');
    for (const { field, resource, locale, sourceVersion, original } of rows)
      await prisma.catalogTranslation.create({
        data: {
          field,
          resource,
          locale,
          sourceVersion,
          published: true,
          text:
            field === 'title' ? '返金済み' : original.replace('Order', '注文'),
        },
      });
    const op = randomUUID();
    await send(20, op);
    await prisma.systemSettings.update({
      where: { id: 'global' },
      data: {
        languageDirectory: [
          languageDirectory[0],
          { ...target, state: 'disabled' },
        ],
      },
    });
    await send(20, op);
    await send(10);
    const messages = await prisma.userNotification.findMany({
      where: { userId: order.userId },
    });
    expect(messages).toHaveLength(2);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          messageLocale: 'ja-JP',
          title: '返金済み',
          message: expect.stringMatching(/注文 #.+ · 返金済み · USD\s*20\.00/),
        }),
        expect.objectContaining({
          messageLocale: 'en-US',
          message: expect.stringMatching(/USD\s*10\.00/),
        }),
      ]),
    );
  });
  it('ties each approved return refund to the original payment and resolves the first attempt before any balance', async () => {
    const { read, pi, notify } = await seed();
    const { order } = await read();
    await prisma.order.update({
      where: { id: order.id },
      data: { status: 'DELIVERED' },
    });
    const item = await prisma.orderItem.create({
      data: {
        orderId: order.id,
        quantity: 2,
        unitPrice: 50,
        totalPrice: 100,
        productSnapshot: { name: 'A' },
      },
    });
    const claim = await prisma.orderReturn.create({
      data: {
        id: randomUUID(),
        itemId: item.id,
        quantity: 1,
        kind: 'EXCHANGE',
        stage: 'RECEIVED',
        reason: 'damage',
        locale: 'en-US',
        revision: 2,
        policy: ['ok', 'review'],
      },
    });
    const op = randomUUID();
    const sendCase = (
      amount?: number,
      operationId = randomUUID(),
      returnId = claim.id,
    ) =>
      refund(post({ amount, operationId, returnId }), {
        params: Promise.resolve({ id: order.id }),
      });
    expect((await sendCase(20)).status).toBe(409);
    await prisma.orderReturn.update({
      where: { id: claim.id },
      data: { kind: 'RETURN', stage: 'REJECTED' },
    });
    expect((await sendCase(20)).status).toBe(409);
    await prisma.orderReturn.update({
      where: { id: claim.id },
      data: { stage: 'RECEIVED' },
    });
    create.mockRejectedValueOnce(new Error('timeout'));
    expect((await sendCase(20, op)).status).toBe(202);
    expect((await sendCase()).status).toBe(409);
    expect((await sendCase(20, op)).status).toBe(202);
    expect(create).toHaveBeenCalledTimes(1);
    const receipt = result({ ...create.mock.calls[0][0], payment_intent: pi });
    await notify(receipt);
    await notify(receipt);
    expect((await sendCase(20, op, randomUUID())).status).toBe(409);
    expect((await sendCase()).status).toBe(200);
    const paid = await read();
    expect(paid.status).toBe('REFUNDED');
    expect(paid.refunds.map(r => Number(r.amountMinor)).sort()).toEqual([
      2000, 8000,
    ]);
    expect(paid.refunds.every(r => r.returnId === claim.id)).toBe(true);
  });
  it('requires durable audit before contacting the provider, then reconciles once after a timeout', async () => {
    const { send, read, notify } = await seed();
    const orderId = (await read()).order.id;
    const op = randomUUID();
    await prisma.$executeRaw`ALTER TABLE admin_audit RENAME TO offline_audit`;
    try {
      expect((await send(10, op)).ok).toBe(false);
      expect(create).not.toHaveBeenCalled();
      expect((await read()).refunds).toHaveLength(0);
    } finally {
      await prisma.$executeRaw`ALTER TABLE offline_audit RENAME TO admin_audit`;
    }
    create.mockRejectedValueOnce(Error('timeout'));
    expect((await send(10, op)).status).toBe(202);
    const { history } = await import('@/lib/server/admin-audit');
    const events = () => history(orderId, 'staff');
    expect(await events()).toContainEqual(
      expect.objectContaining({ version: op, result: 'PENDING' }),
    );
    await prisma.$executeRaw`ALTER TABLE admin_audit RENAME TO offline_audit`;
    try {
      expect((await notify(result(create.mock.calls[0][0]))).ok).toBe(true);
    } finally {
      await prisma.$executeRaw`ALTER TABLE offline_audit RENAME TO admin_audit`;
    }
    expect((await send(10, op)).ok).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
    expect((await events()).filter(event => event.version === op)).toEqual([
      expect.objectContaining({ action: 'refund', result: 'SUCCEEDED' }),
    ]);
    expect(JSON.stringify(await events())).not.toMatch(
      /amount|currency|payment|customer|provider|@/i,
    );
  });
  it('separates identical amounts, rejects changed replay, converges on early full refund and ignores older events', async () => {
    const { send, notify, read } = await seed();
    const op = randomUUID();
    const mail = (sendEmail as jest.Mock)
      .mockClear()
      .mockResolvedValueOnce({ success: false });
    await send(20, op);
    await send(20);
    expect((await (await send(20, op)).json()).data).toMatchObject({
      refundedAmount: 4000,
      available: 6000,
      inFlight: 0,
    });
    const messages = await prisma.userNotification.findMany({
      where: { userId: (await read()).order.userId },
    });
    expect(messages).toHaveLength(2);
    for (const row of messages)
      expect(row).toMatchObject({
        category: 'ORDER_REFUNDED',
        message: expect.stringMatching(/USD\s*20\.00/),
      });
    expect(mail).toHaveBeenCalledTimes(2);
    const failed = messages.find(row => row.emailState === 'FAILED')!;
    const orderId = (await read()).order.id;
    expect(await deliverMessage(orderId, failed.id, true)).toBe('SENT');
    expect(await deliverMessage(orderId, failed.id, true)).toBeNull();
    expect(mail).toHaveBeenCalledTimes(3);
    expect(mail.mock.calls[2][0]).toEqual(mail.mock.calls[0][0]);
    expect(create).toHaveBeenCalledTimes(2);
    expect((await send(21, op)).status).toBe(409);
    create.mockImplementationOnce(async input => {
      const data = result(input);
      expect((await notify(data)).ok).toBe(true);
      await notify({ ...data, status: 'pending' }, 1650000000);
      return data;
    });
    expect((await (await send()).json()).data.fullyRefunded).toBe(true);
    const p = await read();
    expect(p.order.status).toBe('REFUNDED');
    expect(p.refunds).toHaveLength(3);
    expect(
      p.refunds.find(x => Number(x.amountMinor) === 6000)?.succeededAt,
    ).toEqual(new Date(1750000000000));
    expect(p.paidAt).toEqual(new Date(1600000000000));
  });
  it('serializes balance, rejects precision and zero, reserves pending and releases only explicit failure', async () => {
    const { send, notify, read } = await seed();
    for (const n of [0, 1.001, 101]) expect((await send(n)).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
    let item: object = {};
    create.mockImplementationOnce(
      async input => (item = { ...result(input), status: 'pending' }),
    );
    const responses = await Promise.all([send(70), send(70)]);
    expect(responses.filter(r => r.ok)).toHaveLength(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect((await read()).status).toBe('COMPLETED');
    expect((await notify({ ...item, status: 'failed' })).ok).toBe(true);
    expect((await send(100)).ok).toBe(true);
  });
  it('never resends an unknown operation; recovers a lost response via channel list, not charge totals', async () => {
    const { send, read, notify, pi } = await seed();
    const op = randomUUID();
    create.mockRejectedValueOnce(Error('timeout'));
    expect((await send(20, op)).status).toBe(202);
    expect((await send(20, op)).status).toBe(202);
    expect((await send(90)).ok).toBe(false);
    const data = result(create.mock.calls[0][0]);
    list.mockResolvedValue({ data: [data], has_more: false });
    expect(
      (
        await notify(
          {
            payment_intent: pi,
            amount: 10000,
            amount_refunded: 2000,
            currency: 'usd',
          },
          1720000000,
          'charge.refunded',
        )
      ).ok,
    ).toBe(true);
    expect((await (await send(20, op)).json()).data.refundedAmount).toBe(2000);
    expect(create).toHaveBeenCalledTimes(1);
    expect((await read()).refunds).toHaveLength(1);
  });
  it('recovers after a failed commit by replaying the same channel refund', async () => {
    const { send, read, notify } = await seed();
    let data: object = {};
    create.mockImplementationOnce(async input => (data = result(input)));
    await prisma.$executeRawUnsafe(
      "ALTER TABLE orders ADD CONSTRAINT fail_full CHECK (status::text != 'REFUNDED') NOT VALID",
    );
    try {
      expect((await send(100)).ok).toBe(false);
      expect((await read()).status).toBe('COMPLETED');
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE orders DROP CONSTRAINT fail_full',
      );
    }
    expect((await notify(data)).ok).toBe(true);
    await notify(data, 1850000000);
    expect((await read()).refunds[0].succeededAt).toEqual(
      new Date(1750000000000),
    );
  });
  it('blocks legacy evidence and unauthorized requests', async () => {
    const { id, send } = await seed();
    await prisma.payment.update({
      where: { id },
      data: { metadata: { refundedAmount: 2000 } },
    });
    expect((await send(5)).status).toBe(409);
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'buyer' } });
    expect((await send(5)).status).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });
});
