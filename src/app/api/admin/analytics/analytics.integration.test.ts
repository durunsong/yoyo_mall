/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { GET } from './route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
const suite =
  process.env.YOYO_ANALYTICS_TEST === '1' ? describe : describe.skip;
suite('commerce analytics', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_analytics_test')
      throw Error('test only');
  });
  afterAll(() => prisma.$disconnect());
  it('keeps event-local days, original currencies and incomplete rate coverage separate', async () => {
    const user = await prisma.user.create({
      data: { email: randomUUID() + '@example.invalid', role: 'ADMIN' },
    });
    (auth as jest.Mock).mockResolvedValue({ user });
    const order = await prisma.order.create({
      data: {
        userId: user.id,
        orderNumber: randomUUID(),
        status: 'CONFIRMED',
        subtotal: 100,
        totalAmount: 100,
        payments: {
          create: {
            provider: 'stripe',
            currency: 'USD',
            amount: 100,
            status: 'COMPLETED',
            paymentMethod: 'CREDIT_CARD',
            receivedMinor: 10000,
            paidAt: new Date('2025-01-02T07:59:59Z'),
            refunds: {
              create: [true, false].map(ok => ({
                id: randomUUID(),
                requestedBy: 'test',
                reason: 'test',
                fullBalance: false,
                amountMinor: 2000,
                currency: 'USD',
                state: ok ? 'SUCCEEDED' : 'PENDING',
                succeededAt: ok ? new Date('2025-01-02T08:00:00Z') : null,
              })),
            },
          },
        },
      },
    });
    const url =
      'http://localhost/api/admin/analytics?from=2025-01-02&to=2025-01-03&timeZone=America/Los_Angeles&reportCurrency=JPY';
    const read = async () =>
      (await (await GET(new NextRequest(url))).json()).data.commerce.reporting;
    const r = await read();
    expect(r).toBeDefined();
    expect(r.groups).toMatchObject([
      { market: null, day: '2025-01-01', net: 10000, uncoveredReceived: 10000 },
      { market: null, day: '2025-01-02', net: -2000, uncoveredRefunded: 2000 },
    ]);
    expect(r.net).toBeNull();
    expect(
      (await GET(new NextRequest(url.replace('America/Los_Angeles', 'bad'))))
        .status,
    ).toBe(400);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .currency,
    ).toBe('USD');
  });
  it('reconciles exact UTC boundaries, units, currency, historical evidence and admin access', async () => {
    const user = await prisma.user.create({
      data: { email: randomUUID() + '@example.invalid', role: 'ADMIN' },
    });
    const key = randomUUID();
    const product = await prisma.product.create({
      data: {
        sku: key,
        slug: key,
        name: key,
        price: 5,
        category: { create: { name: key, slug: key } },
      },
    });
    const from = new Date(Date.now() - 100000000000);
    const mid = new Date(+from + 1),
      end = new Date(+mid + 1);
    const query = (a: Date, b: Date) =>
      GET(
        new NextRequest(
          `http://localhost/api/admin/analytics?from=${a.toISOString()}&to=${b.toISOString()}`,
        ),
      );
    (auth as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ user: { email: 'nobody@example.invalid' } })
      .mockResolvedValue({ user });
    expect((await query(from, mid)).status).toBe(401);
    expect((await query(from, mid)).status).toBe(403);
    for (const currency of ['USD', 'EUR', 'JPY', 'CNY', 'GBP']) {
      const usd = currency === 'USD';
      await prisma.order.create({
        data: {
          userId: user.id,
          orderNumber: randomUUID(),
          status: usd
            ? 'REFUNDED'
            : currency === 'JPY'
              ? 'CANCELLED'
              : currency === 'CNY'
                ? 'PENDING'
                : 'CONFIRMED',
          currency,
          subtotal: usd ? 100 : 50,
          totalAmount: usd ? 100 : 50,
          items: {
            create: [1, 2].map(quantity => ({
              productId: product.id,
              quantity,
              unitPrice: 5,
              totalPrice: quantity * 5,
              productSnapshot: { name: key },
            })),
          },
          payments: {
            create: {
              paymentMethod: 'CREDIT_CARD',
              provider: 'stripe',
              amount: usd ? 100 : 50,
              currency,
              status: usd ? 'REFUNDED' : 'COMPLETED',
              receivedMinor: usd ? 10000 : currency === 'JPY' ? 50 : 5000,
              paidAt: currency === 'GBP' ? null : from,
              refunds: usd
                ? {
                    create: [2000, 1000, 8000].map(amountMinor => ({
                      id: randomUUID(),
                      amountMinor,
                      reason: 'test',
                      requestedBy: 'test',
                      currency,
                      state: amountMinor === 1000 ? 'PENDING' : 'SUCCEEDED',
                      fullBalance: false,
                      succeededAt:
                        amountMinor === 2000
                          ? from
                          : amountMinor === 8000
                            ? mid
                            : null,
                    })),
                  }
                : undefined,
            },
          },
        },
      });
    }
    const read = async (a: Date, b: Date) =>
      (await (await query(a, b)).json()).data.commerce;
    const first = await read(from, mid);
    expect(first.groups).toHaveLength(2);
    expect(first.groups).toContainEqual(
      expect.objectContaining({
        currency: 'USD',
        received: 10000,
        refunded: 2000,
        net: 8000,
        orders: 1,
        units: 3,
      }),
    );
    expect(first.groups).toContainEqual(
      expect.objectContaining({ currency: 'EUR', net: 5000 }),
    );
    expect(first.unverified).toBeGreaterThan(0);
    expect(first.exceptions).toHaveLength(first.unverified);
    expect(first.exceptions).toContainEqual(
      expect.objectContaining({
        kind: 'payment',
        orderId: expect.any(String),
        orderNumber: expect.any(String),
      }),
    );
    expect(
      first.groups.find((x: { currency: string }) => x.currency === 'USD')
        .products[0],
    ).toMatchObject({ units: 3, orders: 1 });
    expect((await read(mid, end)).groups).toMatchObject([
      { currency: 'USD', received: 0, refunded: 8000, net: -8000, orders: 0 },
    ]);
    expect((await read(end, new Date(+end + 1))).groups).toEqual([]);
    expect((await query(end, from)).status).toBe(400);
  });
});
