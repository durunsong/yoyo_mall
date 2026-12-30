/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { POST, DELETE } from '../shopping-events/route';
import { quoteAccepted, settlement } from '@/lib/server/funnel';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
const suite = process.env.YOYO_FUNNEL_TEST === '1' ? describe : describe.skip;
suite('consent and event sink', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_funnel_test')
      throw Error('test only');
    process.env.SHOPPING_ANALYTICS = '1';
  });
  afterAll(() => prisma.$disconnect());
  it('refuses unknown fields, uses committed facts, and removes an opted-out visit', async () => {
    let cookie = '';
    const request = (body: object) =>
      new NextRequest('http://localhost/api/shopping-events', {
        method: 'POST',
        headers: { cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    process.env.SHOPPING_ANALYTICS = '0';
    expect((await POST(request({ kind: 'search' }))).status).toBe(404);
    process.env.SHOPPING_ANALYTICS = '1';
    const attempt = randomUUID();
    const data = {
      kind: 'checkout',
      locale: 'zh-CN',
      currency: 'USD',
      device: 'mobile',
      source: 'checkout',
      market: 'US',
      attempt,
    };
    expect((await POST(request(data))).ok).toBe(false);
    const accepted = await POST(request({ consent: true }));
    const visit = accepted.cookies.get('shopping_visit')!.value;
    cookie = 'shopping_visit=' + visit;
    expect(
      (await POST(request({ ...data, email: 'never@example.invalid' }))).ok,
    ).toBe(false);
    expect((await POST(request({ ...data, kind: 'purchase' }))).ok).toBe(false);
    expect((await POST(request(data))).status).toBe(204);
    await POST(request(data));
    const id = randomUUID();
    const order = await prisma.order.create({
      data: {
        user: { create: { email: id + '@example.invalid' } },
        orderNumber: id,
        subtotal: 100,
        totalAmount: 100,
        payments: {
          create: {
            amount: 100,
            currency: 'USD',
            provider: 'stripe',
            paymentMethod: 'CREDIT_CARD',
            status: 'PROCESSING',
          },
        },
      },
      include: { payments: true },
    });
    const rows = () =>
      prisma.shoppingEvent.findMany({ where: { visitId: visit } });
    await quoteAccepted(visit, attempt, order.id, 'USD');
    await settlement(order.id);
    expect((await rows()).map(r => r.kind).sort()).toEqual([
      'checkout',
      'quote',
    ]);
    const payment = order.payments[0];
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: 'COMPLETED',
        receivedMinor: 10000,
        paidAt: new Date(),
        refunds: {
          create: [1, 2, 3].map(n => ({
            id: randomUUID(),
            amountMinor: 2000,
            currency: 'USD',
            requestedBy: 'admin',
            reason: 'test',
            fullBalance: false,
            state: n === 3 ? 'PENDING' : 'SUCCEEDED',
            succeededAt: n === 3 ? null : new Date(),
          })),
        },
      },
    });
    await Promise.all([settlement(order.id), settlement(order.id)]);
    expect((await rows()).map(r => r.kind).sort()).toEqual([
      'checkout',
      'purchase',
      'quote',
      'refund',
      'refund',
    ]);
    expect(
      (await rows()).every(r => 'locale' in r && r.locale === 'zh-CN'),
    ).toBe(true);
    expect(JSON.stringify(await rows())).not.toMatch(
      /@example|admin|payment_intent|secret|address/,
    );
    await DELETE(request({}));
    await settlement(order.id);
    expect(await rows()).toHaveLength(0);
  });
});
