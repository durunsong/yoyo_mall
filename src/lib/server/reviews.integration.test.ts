/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getProductDetail, getProductList } from './products';
import { GET, POST } from '@/app/api/products/[id]/reviews/route';
import { GET as orders } from '@/app/api/orders/route';
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('next/headers', () => ({ headers: async () => new Headers(), cookies: async () => new Map() }));
jest.mock('./shopping-preferences', () => ({ storedMarket: async () => '' }));
const suite = process.env.YOYO_REVIEWS_TEST === '1' ? describe : describe.skip;
suite('published reviews on isolated PostgreSQL', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_reviews_test')
      throw Error('Test DB only');
  });
  afterAll(() => prisma.$disconnect());
  const person = () =>
    prisma.user.create({ data: { email: randomUUID() + '@example.invalid' } });
  async function fixture() {
    const user = await person();
    (auth as jest.Mock).mockResolvedValue({ user });
    const sku = randomUUID();
    const { id } = await prisma.product.create({
      data: {
        name: sku,
        slug: sku,
        sku,
        price: 10,
        status: 'PUBLISHED',
        category: { create: { name: sku, slug: sku } },
      },
    });
    const params = Promise.resolve({ id });
    const url = 'http://localhost/api/products/' + id + '/reviews';
    const post = () =>
      POST(
        new NextRequest(url, {
          method: 'POST',
          body: JSON.stringify({ rating: 5, content: 'great' }),
        }),
        { params },
      );
    const get = async (query: string) =>
      (await (await GET(new NextRequest(url + query), { params })).json()).data;
    return { user, id, post, get, sku };
  }
  async function toggle(enabled: boolean) {
    const productDetailConfig = { reviews: { enabled } };
    await prisma.systemSettings.upsert({
      where: { id: 'global' },
      update: { productDetailConfig },
      create: { productDetailConfig },
    });
  }
  beforeEach(() => toggle(true));
  it('links delivered lines, verifies the buyer, and respects disabled submissions', async () => {
    const a = await fixture(),
      b = await fixture();
    const fields = {
      quantity: 1,
      unitPrice: 10,
      totalPrice: 10,
      productSnapshot: {},
    };
    await prisma.order.create({
      data: {
        orderNumber: randomUUID(),
        userId: b.user.id,
        status: 'DELIVERED',
        subtotal: 20,
        totalAmount: 20,
        items: {
          create: [a, b].map(({ id }) => ({ ...fields, productId: id })),
        },
      },
    });
    const links = async () =>
      (
        await (
          await orders(new NextRequest('http://localhost/api/orders'))
        ).json()
      ).data[0].items.map((x: { reviewHref: string }) => x.reviewHref);
    expect(await links()).toEqual(
      expect.arrayContaining(
        [a, b].map(x => '/products/' + x.id + '?tab=reviews#reviews'),
      ),
    );
    expect((await (await b.post()).json()).data.isVerified).toBe(true);
    await toggle(false);
    expect(await links()).toEqual([null, null]);
    expect((await a.post()).status).toBe(403);
  });
  it('replays the winning review even after a concurrent attempt; never republishes a hidden entry', async () => {
    const { post, id, get } = await fixture();
    const replies = await Promise.all([post(), post(), post()]);
    expect(replies.every(r => r.ok)).toBe(true);
    const first = (await get('')).reviews;
    expect(first).toHaveLength(1);
    expect(first[0].isVerified).toBe(false);
    await prisma.review.updateMany({
      where: { productId: id },
      data: { isPublished: false },
    });
    expect((await post()).status).toBe(409);
    expect((await get('')).reviews).toEqual([]);
  });
  it('uses 25 public ratings, not samples of 10/20 or 2 unpublished reviews', async () => {
    const { id, sku, get } = await fixture();
    for (let i = 0; i < 27; i++)
      await prisma.review.create({
        data: {
          productId: id,
          userId: (await person()).id,
          images: [],
          rating: i < 20 ? 5 : 1,
          isPublished: i < 25,
          content: i < 25 ? 'public' : 'hidden',
        },
      });
    expect((await getProductList({ search: sku })).products[0]).toMatchObject({
      rating: 4.2,
      reviews: 25,
    });
    const detail = await getProductDetail(id);
    expect(detail).toMatchObject({ averageRating: 4.2, reviewCount: 25 });
    expect(JSON.stringify(detail)).not.toContain('hidden');
    for (const query of ['?page=2', '?rating=1']) {
      const data = await get(query);
      expect(data.statistics).toMatchObject({
        averageRating: 4.2,
        totalReviews: 25,
        ratingDistribution: { 1: 5, 5: 20 },
      });
      expect(data.reviews).toHaveLength(query.includes('page') ? 10 : 5);
      expect(JSON.stringify(data)).not.toContain('hidden');
    }
  });
});
