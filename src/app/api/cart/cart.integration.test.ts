/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { POST as validate } from '../coupons/validate/route';
import { PUT as preferences } from '../shopping-preferences/route';
import { shoppingPreferences } from '@/lib/server/shopping-preferences';
import { POST as sync } from './sync/route';
import { POST as order } from '../orders/route';
import { POST, GET } from './route';
import { POST as removeLines } from './remove/route';
import { DELETE as removeWishes } from '../wishlist/route';
import { PUT, DELETE } from './[itemId]/route';

jest.mock('@/lib/server/shopping-preferences', () => ({ shoppingPreferences: jest.fn() }));
// Route handlers run outside Next's request context in this suite.
jest.mock('next/headers', () => ({ headers: async () => new Headers(), cookies: async () => new Map() }));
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

  it('deletes only confirmed lines and rolls back mixed owners or changed quantities', async () => {
    const other = await fixture(false);
    await other.add();
    const foreign = await prisma.cartItem.findFirstOrThrow({ where: { userId: other.user.id } });
    const { user, product, add } = await fixture();
    for (const variant of product.variants) await add(variant.id);
    const [first, second] = await prisma.cartItem.findMany({ where: { userId: user.id } });
    const remove = (items: { id: string; quantity: number }[]) =>
      removeLines(request({ items: items.map(({ id, quantity }) => ({ id, quantity })) }));
    expect((await remove([])).status).toBe(400);
    expect((await remove([first, foreign])).status).toBe(409);
    expect((await remove([first, { ...second, quantity: 2 }])).status).toBe(409);
    expect((await remove([first, second])).status).toBe(200);
    expect(await prisma.cartItem.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.cartItem.count({ where: { id: foreign.id } })).toBe(1);
  });

  it('rejects a mixed wishlist batch and keeps unselected rows', async () => {
    const other = await fixture(false);
    const { user, product } = await fixture(false);
    const wish = (userId: string, productId: string) => prisma.wishlistItem.create({ data: { userId, productId } });
    const foreign = await wish(other.user.id, product.id);
    const a = await wish(user.id, product.id);
    const b = await wish(user.id, other.product.id);
    const remove = (ids: string[]) => removeWishes(request({ ids }, 'DELETE'));
    expect((await remove([a.id, foreign.id])).status).toBe(409);
    expect((await remove([a.id])).status).toBe(200);
    expect(await prisma.wishlistItem.count({ where: { id: { in: [b.id, foreign.id] } } })).toBe(2);
  });

  it('prices exact SKUs without deleting denied lines or silently changing coupon currency', async () => {
    const { user, product, add } = await fixture();
    const [a, b] = product.variants;
    await add(a.id, 2);
    await add(b.id);
    const market = await prisma.marketConfig.create({ data: {
      countryName: 'Test', countryCode: 'GB', currency: 'USD', allowedCurrencies: ['USD','EUR'],
      taxRate: 0, dutyRate: 0, insuranceRate: 0, quoteTtlSeconds: 60,
      shippingZones: { create: { name: 'Cart', code: 'cart', baseFee: 0 } },
    } });
    const marketId = market.id;
    const rule = { marketId, currency: 'EUR', revision: 1, operator: 'fixture' };
    await prisma.marketPrice.createMany({ data: [
      { ...rule, unit: `variant:${a.id}`, enabled: true, price: '9.55' },
      { ...rule, unit: `variant:${b.id}`, enabled: false, price: null },
    ] });
    const read = (currency: string, code?: string) => {
      const req = request({ code });
      req.cookies.set(`shopping-${user.id}`, `GB.${currency}`);
      return (code ? validate(req) : GET(req)).then(r => r.json());
    };
    const blocked = await read('EUR');
    expect(blocked.data.summary.subtotal).toBeNull();
    expect(blocked.data.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ variantId: a.id, price: 9.55, lineTotal: 19.1, currency: 'EUR' }),
      expect.objectContaining({ variantId: b.id, price: null, unavailable: 'NOT_FOR_SALE' }),
    ]));
    expect((await read('USD')).data.summary.subtotal).toBe(36);
    await prisma.marketPrice.updateMany({ where: { unit: `variant:${b.id}` }, data: { enabled: true, price: '3.40' } });
    expect((await read('EUR')).data.summary.subtotal).toBe(22.5);
    const coupon = { name: 'Cart', type: 'FIXED_AMOUNT' as const, value: 3, usageLimit: 1 };
    await prisma.coupon.create({ data: { ...coupon, code: 'OLD' } });
    expect((await read('USD', 'OLD')).data.discountAmount).toBe(3);
    expect((await read('EUR', 'OLD')).error).toBe('COUPON_SCOPE');
    // A destination whose base is EUR does not redenominate a USD product coupon.
    await prisma.marketConfig.update({ where: { id: marketId }, data: { currency: 'EUR' } });
    expect((await read('EUR', 'OLD')).error).toBe('COUPON_SCOPE');
    await prisma.coupon.create({ data: { ...coupon, code: 'NEW', marketId, currency: 'EUR', minimumAmount: '22.50' } });
    expect((await read('EUR', 'NEW')).data.discountAmount).toBe(3);
    expect((await read('USD', 'NEW')).error).toBe('COUPON_SCOPE');
    await prisma.coupon.update({ where: { code: 'NEW' }, data: { minimumAmount: '22.51' } });
    expect((await read('EUR', 'NEW')).error).toBe('COUPON_MIN_AMOUNT');
    await prisma.coupon.update({ where: { code: 'NEW' }, data: { marketId: 'elsewhere' } });
    expect((await read('EUR', 'NEW')).error).toBe('COUPON_SCOPE');
    expect(await prisma.couponRedemption.count()).toBe(0);
  });
  it('read-only preview binds quantity, prices and rules; replay cannot append another line', async () => {
    const { user, product, add } = await fixture(false);
    await add();
    const market = await prisma.marketConfig.create({ data: {
      countryName: 'Canada', countryCode: 'CA', currency: 'USD', allowedCurrencies: ['USD','EUR'],
      taxRate: 0, dutyRate: 0, insuranceRate: 0, quoteTtlSeconds: 60,
      shippingZones: { create: { name: 'Zone', code: 'cart-ca', baseFee: 0 } },
    } });
    await prisma.marketPrice.create({ data: { marketId: market.id, currency: 'EUR', unit: `product:${product.id}`,
      revision: 1, operator: 'fixture', price: 19, enabled: true } });
    const coupon = await prisma.coupon.create({ data: { code: 'SAVE', name: 'Save', type: 'FIXED_AMOUNT', value: 3 } });
    const selected = { owner: user.id, previous: 'CA.USD', locale: 'en-US', country: 'CA', currency: 'EUR', revision: market.salesRevision };
    (shoppingPreferences as jest.Mock).mockResolvedValue({ ...selected, currency: 'USD', markets: [
      { country: 'CA', currencies: ['USD','EUR'], revision: market.salesRevision },
    ] });
    const preview = () => preferences(request({ ...selected, preview: true, couponCode: coupon.code }, 'PUT'));
    const apply = (version: string) => preferences(request({ ...selected, version, couponCode: coupon.code }, 'PUT'));
    const res = await preview();
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
    const first = await res.json();
    expect(first).toMatchObject({ subtotal: 19, couponError: 'COUPON_SCOPE', lines: [{ before: 12, price: 19, quantity: 1 }] });
    await add();
    expect((await apply(first.version)).status).toBe(409);
    const second = await (await preview()).json();
    expect(second.subtotal).toBe(38);
    await prisma.marketPrice.updateMany({ where: { marketId: market.id }, data: { revision: 2, price: 20 } });
    expect((await apply(second.version)).status).toBe(409);
    const third = await (await preview()).json();
    for (const response of await Promise.all([apply(third.version), apply(third.version)])) {
      expect(response.headers.get('set-cookie')).toContain('CA.EUR');
    }
    expect(await prisma.cartItem.findMany({ where: { userId: user.id } })).toMatchObject([{ quantity: 2 }]);
    expect((await prisma.inventory.findUniqueOrThrow({ where: { productId: product.id } })).reservedQuantity).toBe(1);
    expect(await prisma.couponRedemption.count({ where: { couponId: coupon.id } })).toBe(0);
  });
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
