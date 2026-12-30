/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { getProductList } from './products';
import { getActiveCategories } from './categories';
jest.mock('./storefront-locale', () => ({
  storefrontLocale: async () => 'en-US',
  storefrontSettings: async () => ({ defaultLanguage: 'en-US' }),
}));
const suite = process.env.YOYO_CATALOG_TEST === '1' ? describe : describe.skip;
suite('catalog filters on disposable PostgreSQL', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_catalog_test')
      throw Error('Test DB only');
  });
  afterAll(() => prisma.$disconnect());
  it('resolves active descendants, ranks SKU before similar names and paginates the filtered set', async () => {
    const slug = randomUUID();
    const root = await prisma.category.create({ data: { name: slug, slug } });
    const child = await prisma.category.create({
      data: { parentId: root.id, name: slug, slug: slug + '-sub' },
    });
    const make = (
      price: number,
      quantity: number,
      option = false,
      draft = false,
    ) =>
      prisma.product.create({
        data: {
          name: option ? 'Exact' : slug,
          categoryId: child.id,
          price,
          sku: randomUUID(),
          slug: randomUUID(),
          status: draft ? 'DRAFT' : 'PUBLISHED',
          inventory: { create: { quantity, reservedQuantity: 1 } },
          ...(option && {
            variants: {
              create: {
                sku: slug,
                name: 'Option',
                price,
                inventory: { create: { quantity: 1 } },
              },
            },
          }),
        },
      });
    const exact = await make(20, 1, true);
    const other = await make(10, 2);
    await make(8, 1);
    await make(50, 2);
    await make(5, 2, false, true);
    for (const category of [root.id, root.slug, child.slug]) {
      const query = {
        category,
        inStock: true,
        search: slug,
        limit: 1,
        minPrice: 10,
        maxPrice: 20,
        sortBy: 'price' as const,
        sortOrder: 'asc' as const,
      };
      const first = await getProductList(query);
      expect(first.pagination.total).toBe(2);
      expect(first.products.map(p => p.id)).toEqual([exact.id]);
      expect(
        (await getProductList({ ...query, page: 2 })).products.map(p => p.id),
      ).toEqual([other.id]);
    }
    expect(
      (await getActiveCategories()).find(c => c.id === root.id)?.productCount,
    ).toBe(4);
    await prisma.category.update({
      where: { id: child.id },
      data: { isActive: false },
    });
    expect((await getProductList({ category: root.id })).products).toEqual([]);
    for (const category of [child.slug, randomUUID()])
      expect(await getProductList({ category })).toMatchObject({
        status: 'invalid-category',
        products: [],
      });
  });

  it('uses the same product, category and variant with translated fields only', async () => {
    const slug = randomUUID();
    const book = await prisma.product.create({
      data: {
        name: 'IKEA BILLY 书架',
        sku: slug,
        slug,
        price: 49,
        status: 'PUBLISHED',
        category: { create: { name: '家具', slug } },
        variants: {
          create: {
            name: '白色',
            price: 52,
            sku: `${slug}-W`,
            inventory: { create: { quantity: 7 } },
          },
        },
      },
      include: { variants: true },
    });
    await prisma.catalogTranslation.createMany({
      data: [
        [`product:${book.id}`, 'IKEA BILLY Bookcase'],
        [`category:${book.categoryId}`, 'Furniture'],
        [`variant:${book.variants[0].id}`, 'White'],
      ].map(([resource, text]) => ({
        resource,
        field: 'name',
        locale: 'en-US',
        published: true,
        sourceVersion: '1',
        text,
      })),
    });
    const detail = await (await import('./products')).getProductDetail(book.id);
    expect(detail).toMatchObject({
      id: book.id,
      name: 'IKEA BILLY Bookcase',
      sku: slug,
      category: { id: book.categoryId, name: 'Furniture' },
      variants: [
        {
          id: book.variants[0].id,
          name: 'White',
          price: 52,
          availableQuantity: 7,
        },
      ],
    });
  });
  it('counts each published bilingual item once and ranks live SKUs before partial matches', async () => {
    const key = randomUUID();
    const category = await prisma.category.create({
      data: { name: key, slug: key },
    });
    const create = (name: string, sku: string, price: number, active = true) =>
      prisma.product.create({
        data: {
          name,
          sku,
          price,
          slug: randomUUID(),
          categoryId: category.id,
          status: active ? 'PUBLISHED' : 'ARCHIVED',
        },
      });
    const book = await create('BILLY 书架', key, 50);
    const similar = await create('BILLY small', `${key}-mini`, 10);
    const hidden = await create('书架', randomUUID(), 20, false);
    await prisma.productVariant.createMany({
      data: [true, false].map(isActive => ({
        name: 'White',
        productId: book.id,
        isActive,
        price: 50,
        sku: `${isActive ? 'WHITE' : 'OLD'}-${key}`,
      })),
    });
    await prisma.catalogTranslation.createMany({
      data: [
        [book.id, 'name', 'BILLY Bookcase'],
        [book.id, 'aliases', 'BILLY bookshelf'],
        [book.id, 'description', 'Natural oak'],
        [book.id, 'shortDesc', 'unreleased'],
        [hidden.id, 'name', 'Bookcase'],
        [hidden.id, 'aliases', 'bookshelf'],
      ].map(([id, field, text]) => ({
        resource: `product:${id}`,
        field,
        text,
        locale: 'en-US',
        sourceVersion: '1',
        published: field !== 'shortDesc',
      })),
    });
    const searchFor = (search: string, page = 1) =>
      getProductList({
        search,
        category: key,
        limit: 1,
        page,
        sortBy: 'price',
      });
    for (const term of [
      '书架',
      ' BOOKCASE ',
      'bookshelf',
      'natural oak',
      `white-${key}`,
    ]) {
      expect(await searchFor(term)).toMatchObject({
        status: 'ready',
        products: [{ id: book.id }],
        pagination: { total: 1 },
      });
    }
    for (const term of ['unreleased', `OLD-${key}`, '%', '_']) {
      expect(await searchFor(term)).toMatchObject({
        status: 'ready',
        products: [],
        pagination: { total: 0 },
      });
    }
    for (const [term, first, second] of [
      ['BILLY', similar.id, book.id],
      [key, book.id, similar.id],
    ]) {
      expect(await searchFor(term)).toMatchObject({
        products: [{ id: first }],
        pagination: { total: 2 },
      });
      expect(await searchFor(term, 2)).toMatchObject({
        products: [{ id: second }],
        pagination: { total: 2 },
      });
    }
  });
});
