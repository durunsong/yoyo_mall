/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { POST, GET } from './route';
import { PUT, DELETE } from './[itemId]/route';

jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
const integration = process.env.YOYO_CART_TEST === '1' ? describe : describe.skip;
integration('cart routes on disposable PostgreSQL', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_cart_test') throw Error('Isolated database required');
  });
  afterAll(() => prisma.$disconnect());

  const request = (body: object, method = 'POST', expected?: number) => new NextRequest('http://localhost/api/cart', {
    method, body: JSON.stringify(body), headers: expected == null ? {} : { 'x-cart-quantity': String(expected) },
  });
  async function fixture() {
    const key = randomUUID();
    const user = await prisma.user.create({ data: { email: `${key}@example.invalid` } });
    (auth as jest.Mock).mockResolvedValue({ user });
    const product = await prisma.product.create({ data: {
      sku: key, slug: key, name: 'A', price: 12, status: 'PUBLISHED',
      category: { create: { name: key, slug: key } }, inventory: { create: { quantity: 4, reservedQuantity: 1 } },
      variants: { create: ['red', 'blue'].map(name => ({ name, sku: key + name, price: 12, inventory: { create: { quantity: 2 } } })) },
    }, include: { variants: true } });
    const add = (variantId?: string, quantity = 1) => POST(request({ productId: product.id, variantId, quantity }));
    return { add, user, product };
  }

  it('serializes concurrent adds, caps at available stock and separates variants', async () => {
    const { add, product, user } = await fixture();
    const results = await Promise.all([add(), add(), add(), add()]);
    expect(results.filter(r => r.ok)).toHaveLength(3);
    const rows = await prisma.cartItem.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(3);
    for (const v of product.variants) {
      const both = await Promise.all([add(v.id), add(v.id)]);
      expect(both.every(r => r.ok)).toBe(true);
      expect((await add(v.id)).status).toBe(400);
    }
    const cart = await (await GET(new NextRequest('http://localhost/api/cart'))).json();
    expect(cart.data.summary).toMatchObject({ totalItems: 7, itemCount: 3 });
    expect((await add(undefined, 1.5)).status).toBe(400);
  });

  it('does not borrow parent stock when a variant lacks inventory', async () => {
    const { product, add } = await fixture();
    const variant = await prisma.productVariant.create({ data: {
      name: 'unstocked', productId: product.id, sku: randomUUID(), price: 12,
    } });
    expect((await add(variant.id)).status).toBe(400);
  });

  it('rejects stale quantity and delete requests without clobbering another tab', async () => {
    const { add } = await fixture();
    const { data } = await (await add()).json();
    const context = { params: Promise.resolve({ itemId: data.id }) };
    expect((await PUT(request({ quantity: 2 }, 'PUT', 1), context)).ok).toBe(true);
    expect((await PUT(request({ quantity: 3 }, 'PUT', 1), context)).status).toBe(409);
    expect((await DELETE(request({}, 'DELETE', 1), context)).status).toBe(409);
    expect((await PUT(request({ quantity: 4 }, 'PUT', 2), context)).status).toBe(400);
    expect((await DELETE(request({}, 'DELETE', 2), context)).ok).toBe(true);
    expect(await prisma.cartItem.findUnique({ where: { id: data.id } })).toBeNull();
  });
});
