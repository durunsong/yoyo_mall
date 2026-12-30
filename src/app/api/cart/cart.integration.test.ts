/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { POST as sync } from './sync/route';
import { POST as order } from '../orders/route';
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
  async function fixture(withVariants = true) {
    const key = randomUUID();
    const user = await prisma.user.create({ data: { email: `${key}@example.invalid` } });
    (auth as jest.Mock).mockResolvedValue({ user });
    const product = await prisma.product.create({ data: {
      sku: key, slug: key, name: 'A', price: 12, status: 'PUBLISHED',
      category: { create: { name: key, slug: key } }, inventory: { create: { quantity: 4, reservedQuantity: 1 } },
      variants: { create: (withVariants ? ['red', 'blue'] : []).map(name => ({ name, sku: key + name, price: 12, inventory: { create: { quantity: 2 } } })) },
    }, include: { variants: true } });
    const add = (variantId?: string, quantity = 1) => POST(request({ productId: product.id, variantId, quantity }));
    return { add, user, product };
  }

  it('reviews the exact draft before merging and replays a lost response only once', async () => {
    const { user, product, add } = await fixture();
    const [a, b] = product.variants;
    await prisma.inventory.update({ where: { variantId: a.id }, data: { quantity: 3 } });
    expect((await add(a.id)).ok).toBe(true);
    const items = [a, b].map((v, i) => ({ productId: product.id, variantId: v.id, quantity: 2 - i }));
    const input = { batchId: randomUUID(), items };
    const preview = await (await sync(request(input))).json();
    expect(preview.state).toBe('review');
    expect(await prisma.cartItem.count({ where: { userId: user.id } })).toBe(1);
    await prisma.productVariant.update({ where: { id: a.id }, data: { price: 13 } });
    const updated = await (await sync(request({ ...input, confirmation: preview.version }))).json();
    expect(updated.state).toBe('review');
    expect(updated.items[0].price).toBe(13);
    await prisma.catalogTranslation.create({ data: {
      resource: `variant:${a.id}`, field: 'name', locale: 'zh-CN', text: '红色', published: true, sourceVersion: 'fixture',
    } });
    const translated = request(input);
    translated.cookies.set('locale', 'zh-CN');
    const changed = await (await sync(translated)).json();
    expect(changed.items[0].name).toContain('红色');
    expect(changed.version).toBe(updated.version);
    const send = async () => (await sync(request({ ...input, confirmation: updated.version }))).json();
    const results = await Promise.all([send(), send()]);
    expect(results[0].state).toBe('merged');
    expect(results[1]).toEqual(results[0]);
    const old = process.env.PAUSE_GUEST_CART_MERGE;
    try {
      process.env.PAUSE_GUEST_CART_MERGE = '1';
      expect(await send()).toEqual(results[0]);
      expect((await sync(request({ ...input, batchId: randomUUID() }))).status).toBe(503);
    } finally {
      if (old === undefined) delete process.env.PAUSE_GUEST_CART_MERGE;
      else process.env.PAUSE_GUEST_CART_MERGE = old;
    }
    expect((await sync(request({ ...input, items: [items[0]] }))).status).toBe(409);
    const rows = await prisma.cartItem.findMany({ where: { userId: user.id } });
    expect(rows.map(r => r.quantity).sort()).toEqual([1, 3]);
    const other = await fixture();
    expect((await sync(request(input))).status).toBe(409);
    expect(await prisma.cartItem.count({ where: { userId: other.user.id } })).toBe(0);
  });
  it('previews guests without writing, blocks checkout and refuses unavailable or excessive batches atomically', async () => {
    const { user, product } = await fixture();
    const items = [{ productId: product.id, variantId: product.variants[0].id, quantity: 3 }, { productId: randomUUID(), quantity: 1 }];
    (auth as jest.Mock).mockResolvedValue(null);
    expect((await order(request({ items }))).status).toBe(401);
    const input = { batchId: randomUUID(), items };
    expect((await sync(request(input))).status).toBe(401);
    const guest = await (await sync(request({ ...input, preview: true }))).json();
    expect(guest.items.map((row: { available: number }) => row.available)).toEqual([2, 0]);
    (auth as jest.Mock).mockResolvedValue({ user });
    const review = await (await sync(request(input))).json();
    expect((await (await sync(request({ ...input, confirmation: review.version }))).json()).state).toBe('review');
    expect(await prisma.cartItem.count({ where: { userId: user.id } })).toBe(0);
    expect((await sync(request({ items: [{ id: product.id, quantity: 1, variantId: product.variants[0].id }] }))).ok).toBe(true);
  });

  it('serializes concurrent adds, caps at available stock and separates variants', async () => {
    const { add, product, user } = await fixture(false);
    const results = await Promise.all([add(), add(), add(), add()]);
    expect(results.filter(r => r.ok)).toHaveLength(3);
    const rows = await prisma.cartItem.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(3);
    const variants = await Promise.all(['red', 'blue'].map(name => prisma.productVariant.create({ data: { productId: product.id, name, sku: randomUUID(), price: 12, inventory: { create: { quantity: 2 } } } })));
    for (const v of variants) {
      const both = await Promise.all([add(v.id), add(v.id)]);
      expect(both.every(r => r.ok)).toBe(true);
      expect((await add(v.id)).status).toBe(400);
    }
    const cart = await (await GET(new NextRequest('http://localhost/api/cart'))).json();
    expect(cart.data.summary).toMatchObject({ totalItems: 7, itemCount: 3 });
    expect((await add(undefined, 1.5)).status).toBe(400);
  });

  it('does not silently add the parent when the shopper has to choose a variant', async () => {
    const { product, add } = await fixture();
    expect((await add()).status).toBe(400);
    const variant = product.variants[0];
    const { data } = await (await add(variant.id)).json();
    await prisma.productVariant.updateMany({ where: { productId: product.id }, data: { isActive: false } });
    expect((await add()).status).toBe(400);
    expect((await PUT(request({ quantity: 2 }, 'PUT', 1), { params: Promise.resolve({ itemId: data.id }) })).ok).toBe(false);
    expect((await DELETE(request({}, 'DELETE', 1), { params: Promise.resolve({ itemId: data.id }) })).ok).toBe(true);
  });

  it('does not borrow parent stock when a variant lacks inventory', async () => {
    const { product, add } = await fixture();
    const variant = await prisma.productVariant.create({ data: {
      name: 'unstocked', productId: product.id, sku: randomUUID(), price: 12,
    } });
    expect((await add(variant.id)).status).toBe(400);
  });

  it('rejects stale quantity and delete requests without clobbering another tab', async () => {
    const { add } = await fixture(false);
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
