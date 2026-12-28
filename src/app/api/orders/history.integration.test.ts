/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { GET } from './route';
import { GET as detail } from './[id]/route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
const suite = process.env.YOYO_HISTORY_TEST === '1' ? describe : describe.skip;
suite('customer history across pages', () => {
  const prefix = randomUUID();
  const url = 'http://localhost/api/orders';
  const list = async (query = '') =>
    (await GET(new NextRequest(url + '?' + query))).json();
  const read = (id: string) =>
    detail(new NextRequest(url + '/' + id), {
      params: Promise.resolve({ id }),
    });
  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_history_test')
      throw Error('test only');
    for (const count of [1, 23]) {
      const user = await prisma.user.create({
        data: { email: randomUUID() + '@example.invalid' },
      });
      (auth as jest.Mock).mockResolvedValue({ user });
      for (let i = 0; i < count; i++)
        await prisma.order.create({
          data: {
            id: prefix + '-' + count + '-' + i,
            orderNumber: prefix + '-' + count + '-' + i,
            userId: user.id,
            createdAt: new Date(i === 0 ? 0 : 1),
            status: i === 1 ? 'SHIPPED' : 'PENDING',
            currency: i ? 'USD' : 'JPY',
            subtotal: 100,
            totalAmount: 100,
            items: {
              create: {
                quantity: 1,
                unitPrice: 100,
                totalPrice: 100,
                productSnapshot:
                  i === 2
                    ? JSON.stringify({ name: 'Legacy Tripod' })
                    : i
                      ? 'invalid'
                      : { name: 'Old Camera' },
              },
            },
          },
        });
    }
  });
  afterAll(() => prisma.$disconnect());
  it('scopes status totals, stabilizes ties and filters before slicing', async () => {
    const filtered = await list('status=SHIPPED');
    expect(filtered.counts).toMatchObject({ all: 23, PENDING: 22, SHIPPED: 1 });
    expect(filtered.pagination.total).toBe(1);
    expect((await list('search=tripod')).data[0]?.items[0].displayName).toBe(
      'Legacy Tripod',
    );
    const ids = (
      await Promise.all([1, 2, 3].map(page => list('limit=10&page=' + page)))
    ).flatMap(r => r.data.map((o: { id: string }) => o.id));
    expect(ids).toHaveLength(23);
    expect(new Set(ids).size).toBe(23);
    expect(ids).not.toContain(prefix + '-1-0');
    for (const search of ['camera', prefix + '-23-0']) {
      const result = await list('search=' + search);
      expect(result.data.map((o: { id: string }) => o.id)).toEqual([
        prefix + '-23-0',
      ]);
      expect(result.data[0].items[0].displayName).toBe('Old Camera');
    }
    expect((await list('search=' + prefix + '-1-0')).data).toHaveLength(0);
    expect((await read(prefix + '-1-0')).status).toBe(404);
  });
  it('retains the snapshot and original amount, tolerating malformed legacy text', async () => {
    const row = (await list('page=2')).data.at(-1);
    expect(row.currency).toBe('JPY');
    const one = (await (await read(row.id)).json()).data;
    expect(one).toMatchObject({
      currency: 'JPY',
      totalAmount: row.totalAmount,
    });
    expect(one.items[0].displayName).toBe('Old Camera');
    expect((await read(prefix + '-23-1')).status).toBe(200);
  });
  it('rejects fractional and overflowing pagination', async () => {
    for (const query of ['page=1.2', 'limit=2.7', 'page=999999999999'])
      expect((await GET(new NextRequest(url + '?' + query))).status).toBe(400);
  });
});
