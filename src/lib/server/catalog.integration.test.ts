/** @jest-environment node */
import { changeRelease, liveRelease, ReleaseError } from './home-release-store';
import { priceBooks } from './market-prices';
import { priceBasket } from './checkout-quote';
import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import {
  getProductDetail,
  getHomepageProducts,
  getDiscountedProducts,
  getProductList,
} from './products';
import { getActiveCategories } from './categories';
let mockCountry = '';
jest.mock('./shopping-preferences', () => ({
  storedMarket: async () => (mockCountry ? `${mockCountry}.EUR` : ''),
}));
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
  it('quotes the actual unit and blocks forbidden or expired prices in checkout', async () => {
    const sku = randomUUID();
    const p = await prisma.product.create({
      data: {
        name: sku,
        sku,
        slug: sku,
        price: 100,
        status: 'PUBLISHED',
        category: { create: { name: sku, slug: sku } },
        inventory: { create: { quantity: 3 } },
      },
    });
    const market = await prisma.marketConfig.create({
      data: {
        countryCode: 'CN',
        countryName: 'China',
        currency: 'CNY',
        allowedCurrencies: ['CNY', 'USD'],
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 60,
        shippingZones: { create: { name: sku, code: sku, baseFee: 0 } },
      },
      include: { shippingZones: true },
    });
    const basket = (currency = 'CNY', variantId?: string) =>
      priceBasket(
        prisma,
        market,
        [{ productId: p.id, variantId, quantity: 1 }],
        undefined,
        currency,
      );
    const preview = async (unit = `product:${p.id}`) => {
      const item = await prisma.product.findUniqueOrThrow({
        where: { id: p.id },
        include: { category: true, variants: true },
      });
      return (await priceBooks(prisma, market, 'CNY', [item])).books.get(
        p.id,
      )?.[unit];
    };
    expect((await basket('USD')).totals.subtotal).toBe(100);
    await expect(basket()).rejects.toThrow('INVALID_CURRENCY');
    const rate = await prisma.rateVersion.create({
      data: {
        base: 'USD',
        target: 'CNY',
        pair: 'CNY/USD',
        revision: 1,
        source: 'test',
        rate: '7.20',
        startsAt: new Date(0),
        endsAt: new Date('2100-01-01'),
        adjustment: 0,
        precision: 2,
        rounding: 'HALF_UP',
        reversible: false,
        operator: 'test',
      },
    });
    expect(await preview()).toMatchObject({
      amount: '720.00',
      versionId: rate.id,
    });
    const key = {
      marketId: market.id,
      currency: 'CNY',
      unit: `product:${p.id}`,
    };
    const data = {
      ...key,
      price: 699,
      enabled: true,
      operator: 'test',
      revision: 1,
    };
    await prisma.marketPrice.create({ data });
    await expect(prisma.marketPrice.create({ data })).rejects.toMatchObject({
      code: 'P2002',
    });
    expect(await preview()).toMatchObject({
      amount: '699.00',
      source: 'override',
    });
    expect((await basket()).lines[0].productSnapshot).toMatchObject({
      price: 699,
      currency: 'CNY',
      pricing: { source: 'override', revision: 1, versionId: null },
    });
    await prisma.marketPrice.create({
      data: { ...data, currency: 'USD', price: 95 },
    });
    expect((await basket('USD')).totals.subtotal).toBe(95);
    await prisma.marketPrice.updateMany({
      where: key,
      data: { enabled: false },
    });
    await expect(basket()).rejects.toThrow('NOT_FOR_SALE');
    await prisma.marketPrice.updateMany({
      where: key,
      data: { enabled: true, price: null },
    });
    expect(await preview()).toMatchObject({
      amount: '720.00',
      versionId: rate.id,
    });
    await prisma.marketPrice.updateMany({ where: key, data: { price: 699 } });
    const v = await prisma.productVariant.create({
      data: {
        productId: p.id,
        name: 'oak',
        price: 110,
        sku: sku + '-v',
        inventory: { create: { quantity: 2 } },
      },
    });
    expect(await preview(`variant:${v.id}`)).toMatchObject({
      amount: '792.00',
    });
    expect((await basket('USD', v.id)).totals.subtotal).toBe(110);
    expect((await basket('CNY', v.id)).lines[0].productSnapshot).toMatchObject({
      price: 792,
      currency: 'CNY',
      pricing: {
        unit: `variant:${v.id}`,
        source: 'exchange',
        versionId: rate.id,
      },
    });
    await prisma.rateVersion.update({
      where: { id: rate.id },
      data: { endsAt: new Date(1) },
    });
    expect(await preview(`variant:${v.id}`)).toMatchObject({
      reason: 'EXPIRED',
    });
    await expect(basket('CNY', v.id)).rejects.toThrow('INVALID_CURRENCY');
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
  it('filters, sorts, counts and pages the same available prices as detail, deals and recommendations', async () => {
    const key = randomUUID();
    const market = await prisma.marketConfig.create({
      data: {
        countryCode: 'DE',
        countryName: 'Germany',
        currency: 'EUR',
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 60,
        shippingZones: { create: { code: key, name: key, baseFee: 0 } },
      },
    });
    const category = await prisma.category.create({
      data: { name: key, slug: key },
    });
    const make = (price: number) =>
      prisma.product.create({
        data: {
          name: key + price,
          sku: key + price,
          slug: key + price,
          price,
          // The rate publication suite in this database creates a GBP/EUR rate.
          currency: 'JPY',
          categoryId: category.id,
          status: 'PUBLISHED',
          inventory: { create: { quantity: 3 } },
        },
      });
    const [a, b, c, d] = await Promise.all([10, 20, 30, 40].map(make));
    const v = await prisma.productVariant.create({
      data: {
        productId: b.id,
        sku: key + 'sku',
        name: 'Blue',
        price: 25,
        inventory: { create: { quantity: 1 } },
      },
    });
    for (const [unit, price] of [
      [`product:${a.id}`, 80],
      [`product:${b.id}`, 75],
      [`variant:${v.id}`, 45],
      [`product:${d.id}`, 20],
    ] as const)
      await prisma.marketPrice.create({
        data: {
          unit,
          marketId: market.id,
          currency: 'EUR',
          price,
          comparePrice: 90,
          revision: 1,
          operator: 'test',
          enabled: price !== 20,
        },
      });
    mockCountry = 'DE';
    try {
      const query = {
        category: key,
        sortBy: 'price' as const,
        limit: 1,
        minPrice: 45,
        maxPrice: 80,
      };
      expect(await getProductList(query)).toMatchObject({
        status: 'ready',
        pagination: { total: 2, totalPages: 2 },
        products: [{ id: b.id, price: 45, originalPrice: 90, currency: 'EUR' }],
      });
      expect(
        (await getProductList({ ...query, page: 2 })).products.map(p => p.id),
      ).toEqual([a.id]);
      expect(
        (await getProductList({ ...query, minPrice: 46 })).pagination.total,
      ).toBe(1);
      expect(await getProductDetail(b.id)).toMatchObject({
        currency: 'EUR',
        price: 45,
        variants: [{ id: v.id, price: 45, comparePrice: 90 }],
      });
      for (const list of [
        await getHomepageProducts(4, [a.id, b.id, c.id, d.id]),
        await getDiscountedProducts(20),
      ]) {
        expect(list.map(p => p.id).sort()).toEqual([a.id, b.id].sort());
      }
      expect(
        (await getActiveCategories()).find(cat => cat.id === category.id)
          ?.productCount,
      ).toBe(2);
      // A cheaper item beyond the first pricing batch must still win page one.
      const group = randomUUID();
      await prisma.product.createMany({
        data: Array.from({ length: 501 }, (_, i) => ({
          id: `${group}-${1000 + i}`,
          name: group,
          sku: `${group}-${i}`,
          slug: `${group}-${i}`,
          currency: 'EUR',
          price: i === 500 ? 1 : 9,
          categoryId: category.id,
          status: 'PUBLISHED' as const,
        })),
      });
      expect(
        await getProductList({ search: group, sortBy: 'price', limit: 1 }),
      ).toMatchObject({
        pagination: { total: 501 },
        products: [{ id: `${group}-1500`, price: 1 }],
      });
      for (const id of [c.id, d.id])
        expect(await getProductDetail(id)).toMatchObject({
          inStock: false,
          priceUnavailable: true,
          price: null,
        });
    } finally {
      mockCountry = '';
    }
    expect((await getProductDetail(a.id))?.price).toBe(10);
  });
});

suite('managed SKU operations', () => {
  beforeAll(() => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_catalog_test')
      throw Error('Test DB only');
  });
  afterAll(() => prisma.$disconnect());
  it('honors scheduled visibility and an immutable held quantity, rearms alerts only after recovery', async () => {
    const slug = randomUUID();
    const category = await prisma.category.create({
      data: { slug, name: slug },
    });
    const old = await prisma.product.create({
      data: {
        name: slug,
        slug,
        sku: slug,
        price: 11,
        categoryId: category.id,
        status: 'PUBLISHED',
      },
    });
    mockCountry = '';
    expect(await getProductDetail(old.id)).not.toBeNull();
    await prisma.product.update({
      where: { id: old.id },
      data: { saleFrom: new Date(Date.now() + 60000) },
    });
    expect(await getProductDetail(old.id)).toBeNull();
    const { writeOptions } = await import('./product-operations');
    const option = {
      sku: slug + '-A',
      price: 12,
      name: 'A',
      quantity: 4,
      lowStockThreshold: 2,
      isActive: true,
      image: null,
      attributes: [{ name: 'Size', value: 'S' }],
    };
    const save = (variants: Parameters<typeof writeOptions>[2]) =>
      prisma.$transaction(tx => writeOptions(tx, old, variants));
    await save([option]);
    const variant = await prisma.productVariant.findUniqueOrThrow({
      where: { sku: option.sku },
      include: { inventory: true },
    });
    const where = { variantId: variant.id };
    const reserve = (n: number) =>
      prisma.inventory.update({ where, data: { reservedQuantity: n } });
    const first = await reserve(2);
    expect(first.stockCycle).toBe(1);
    expect((await reserve(3)).stockCycle).toBe(1);
    await expect(
      save([{ ...option, id: variant.id, previousQuantity: 4, quantity: 2 }]),
    ).rejects.toThrow('HELD');
    expect(await prisma.inventory.findUnique({ where })).toMatchObject({
      quantity: 4,
      reservedQuantity: 3,
    });
    await reserve(0);
    expect((await reserve(2)).stockCycle).toBe(2);
    const previousDraft = { ...option, id: variant.id, previousQuantity: 4 };
    await prisma.inventory.update({
      where,
      data: { quantity: 3, reservedQuantity: 1 },
    });
    await expect(save([previousDraft])).rejects.toThrow('STALE');
    expect(await prisma.inventory.findUnique({ where })).toMatchObject({
      quantity: 3,
      reservedQuantity: 1,
    });
    await reserve(2);
    await save([
      {
        ...option,
        quantity: 3,
        previousQuantity: 3,
        id: variant.id,
        isActive: false,
      },
    ]);
    expect(await prisma.inventory.findUnique({ where })).toMatchObject({
      reservedQuantity: 2,
    });
    await prisma.product.update({
      where: { id: old.id },
      data: { saleFrom: null },
    });
    expect((await getProductDetail(old.id))?.variants).toEqual([]);
    await prisma.product.update({
      where: { id: old.id },
      data: { saleUntil: new Date() },
    });
    expect(await getProductDetail(old.id)).toBeNull();
  });
});

suite('catalog transfer on a disposable catalog', () => {
  beforeAll(async () => {
    const u = new URL(process.env.DATABASE_URL!);
    if (u.hostname !== '127.0.0.1' || u.pathname !== '/yoyo_catalog_test')
      throw Error('Test DB only');
    await prisma.user.createMany({
      skipDuplicates: true,
      data: ['op'].map(id => ({
        id,
        email: `${id}@example.invalid`,
        role: 'ADMIN' as const,
      })),
    });
  });
  afterAll(() => prisma.$disconnect());
  it('round-trips localized SKU prices, rolls back one failed product and replays only unfinished work', async () => {
    const { exportRows, transfer } = await import('./catalog-transfer');
    const key = randomUUID();
    const market = await prisma.marketConfig.create({
      data: {
        countryCode: 'XZ',
        countryName: 'test',
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: { create: { code: key, name: key, baseFee: 0 } },
      },
    });
    const p = await prisma.product.create({
      data: {
        sku: key,
        slug: key,
        name: '盘',
        description: 'keep',
        price: 17,
        category: { create: { name: key, slug: key } },
        images: { create: { url: 'https://example.invalid/test.png' } },
        variants: {
          create: ['A', 'B'].map(name => ({
            name,
            sku: key + name,
            price: 12,
            inventory: { create: { quantity: 5, reservedQuantity: 2 } },
          })),
        },
      },
      include: { variants: true, images: true },
    });
    const v = p.variants[0];
    await prisma.productVariant.update({
      where: { id: v.id },
      data: { imageId: p.images[0].id },
    });
    await prisma.catalogTranslation.create({
      data: {
        resource: 'variant:' + v.id,
        field: 'name',
        locale: 'zh-CN',
        text: '红色',
        published: true,
        sourceVersion: 'old',
      },
    });
    const unit = 'variant:' + v.id;
    await prisma.marketPrice.create({
      data: {
        unit,
        marketId: market.id,
        currency: 'USD',
        revision: 1,
        enabled: true,
        price: 10,
        operator: 'seed',
      },
    });
    const file = await exportRows([p.id], 'op');
    const r = file.rows[0];
    r.description = '';
    r.prices[0].price = '11';
    const copy = {
      ...r,
      key: key + '2',
      operation: 'create' as const,
      sku: key + 'COPY',
      variants: r.variants.map(a => ({ ...a, sku: a.sku + 'COPY' })),
    };
    file.rows.push(copy);
    const run = (confirm: boolean) => transfer(file, 'op', confirm);
    expect((await run(true))[0].error).toBe('preview');
    expect((await run(false)).map(a => a.status)).toEqual(['update', 'create']);
    await prisma.product.update({
      where: { id: p.id },
      data: { name: 'changed' },
    });
    expect((await run(true)).map(a => a.status)).toEqual(['error', 'saved']);
    expect(
      (await prisma.marketPrice.findFirstOrThrow({ where: { unit } })).revision,
    ).toBe(1);
    const fresh = (await exportRows([p.id], 'op')).rows[0];
    fresh.prices[0].price = '11';
    fresh.description = '';
    file.rows[0] = fresh;
    expect((await run(false)).map(a => a.status)).toEqual([
      'update',
      'replayed',
    ]);
    // Make the last statement fail *after* price and product writes in this disposable clone.
    await prisma.$executeRaw`ALTER TABLE catalog_transfers ADD CONSTRAINT simulated_outage CHECK ("productId" IS NULL) NOT VALID`;
    try {
      expect((await run(true)).map(a => a.status)).toEqual([
        'error',
        'replayed',
      ]);
      expect((await exportRows([p.id], 'op')).rows[0].revision).toBe(
        fresh.revision,
      );
    } finally {
      await prisma.$executeRaw`ALTER TABLE catalog_transfers DROP CONSTRAINT simulated_outage`;
    }
    expect((await run(true)).map(a => a.status)).toEqual(['saved', 'replayed']);
    expect((await run(true)).map(a => a.status)).toEqual([
      'replayed',
      'replayed',
    ]);
    const result = (await exportRows([p.id], 'op')).rows[0];
    expect(result).toMatchObject({
      description: 'keep',
      name: 'changed',
      translations: [{ text: '红色' }],
      prices: [{ unit, price: '11', currency: 'USD' }],
    });
    const clone = await prisma.product.findUniqueOrThrow({
      where: { sku: copy.sku },
      include: { variants: { include: { inventory: true } }, images: true },
    });
    expect(clone.status).toBe('DRAFT');
    expect(clone.variants).toHaveLength(2);
    expect(
      clone.variants.every(
        a => a.inventory?.quantity === 0 && a.inventory.reservedQuantity === 0,
      ),
    ).toBe(true);
    expect(clone.variants.find(a => a.imageId)?.imageId).toBe(
      clone.images[0].id,
    );
    const bad = await exportRows([p.id], 'op');
    bad.rows[0].name = 'partial';
    bad.rows[0].prices[0].marketId = 'missing';
    expect((await transfer(bad, 'op', false))[0].error).toBe(
      'prices.0.marketId',
    );
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).name,
    ).toBe('changed');
  });
});

suite('scheduled home overrides', () => {
  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_catalog_test')
      throw Error('Test DB only');
    await prisma.user.createMany({
      skipDuplicates: true,
      data: ['editor', 'editor2', 'publisher', 'admin'].map(id => ({
        id,
        email: `${id}@example.invalid`,
        role: 'ADMIN' as const,
      })),
    });
  });
  afterAll(() => prisma.$disconnect());
  it('keeps the legacy baseline intact; serializes publication, replays and restores snapshots', async () => {
    const old = await prisma.homeConfig.create({ data: { modules: [] } });
    const input = {
      action: 'save',
      scope: 'store',
      startsAt: new Date(Date.now() - 60000).toISOString(),
      endsAt: new Date(Date.now() + 60000).toISOString(),
      modules: [
        { id: 'hero', type: 'banner', enabled: true, order: 1, config: {} },
      ],
    };
    const banner = await prisma.homeBanner.create({
      data: { imageUrl: '/icons/share.svg' },
    });
    const save = () => changeRelease(input, 'editor');
    const draft = await save();
    expect(await liveRelease('US')).toBeUndefined();
    const publish = (id: string, revision = 1) =>
      changeRelease({ action: 'publish', id, revision }, 'publisher');
    await prisma.homeBanner.delete({ where: { id: banner.id } });
    await expect(publish(draft.id)).rejects.toThrow('素材');
    await prisma.homeBanner.create({ data: banner });
    await changeRelease({ ...input, id: draft.id, revision: 1 }, 'editor2');
    await expect(publish(draft.id)).rejects.toThrow('过期');
    const other = await save();
    const race = await Promise.allSettled([
      publish(draft.id, 2),
      publish(other.id),
    ]);
    expect(race.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(race.find(r => r.status === 'rejected')?.reason).toBeInstanceOf(
      ReleaseError,
    );
    const live = (await liveRelease('US'))!;
    expect(live.publishedBy).toBe('publisher');
    expect((await publish(live.id, live.revision)).publishedAt).toEqual(
      live.publishedAt,
    );
    await changeRelease(
      { action: 'withdraw', id: live.id, revision: live.revision },
      'admin',
    );
    expect(await liveRelease('US')).toBeUndefined();
    const restore = await changeRelease(
      { ...input, action: 'restore', id: live.id, revision: live.revision },
      'admin',
    );
    expect(restore).toMatchObject({
      restoredFrom: live.id,
      editedBy: 'admin',
      publishedAt: null,
      banners: live.banners,
    });
    expect(restore.id).not.toBe(live.id);
    await publish(restore.id);
    await prisma.$executeRaw`ALTER TABLE home_releases RENAME TO suspended_releases`;
    try {
      for (let i = 0; i < 2; i++)
        expect(await liveRelease('US')).toBeUndefined();
      expect(
        await prisma.homeConfig.findUnique({ where: { id: old.id } }),
      ).toEqual(old);
    } finally {
      await prisma.$executeRaw`ALTER TABLE suspended_releases RENAME TO home_releases`;
    }
    expect((await liveRelease('GB'))?.id).toBe(restore.id);
    expect(await prisma.homeRelease.count()).toBe(3);
  });
});

suite('published custom pages', () => {
  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/yoyo_catalog_test')
      throw Error('Test DB only');
    await prisma.user.createMany({
      skipDuplicates: true,
      data: ['editor', 'admin'].map(id => ({
        id,
        email: `${id}@example.invalid`,
        role: 'ADMIN' as const,
      })),
    });
  });
  afterAll(() => prisma.$disconnect());
  it('keeps legacy links and frozen images across new drafts, conflicts, rollback and withdrawal', async () => {
    const { writePage, readPages, mediaInUse } = await import('./store-pages');
    const old = await prisma.footerSection.create({
      data: {
        key: randomUUID(),
        title: 'Old',
        links: {
          create: { href: 'https://example.invalid/help', name: 'Help' },
        },
      },
      include: { links: true },
    });
    const data = {
      slug: 'guide',
      scope: 'store',
      locale: 'en-US',
      title: 'New guide',
      body: 'How to',
      order: 1,
      image: '/icons/share.svg',
      alt: 'Share',
      header: true,
      footer: true,
    };
    const draft = await writePage({ action: 'save', data }, 'editor');
    expect(await readPages('store', 'en-US')).toHaveLength(0);
    await expect(
      writePage({ action: 'save', data }, 'editor'),
    ).rejects.toMatchObject({ code: 'P2002' });
    const ref = { id: draft.id, revision: 1, published: null };
    await writePage({ ...ref, action: 'publish' }, 'admin');
    await writePage(
      {
        ...ref,
        published: 1,
        action: 'save',
        data: { ...data, image: '/icons/web-logo.svg' },
      },
      'editor',
    );
    await expect(
      writePage({ ...ref, action: 'withdraw' }, 'admin'),
    ).rejects.toThrow();
    expect((await readPages('store', 'en-US'))[0]).toMatchObject({
      image: data.image,
    });
    await writePage(
      { ...ref, action: 'publish', revision: 2, published: 1 },
      'admin',
    );
    expect(await mediaInUse(['icons/share.svg'])).toBe(true);
    expect((await readPages('GB', 'en-US'))[0]).toMatchObject({
      image: '/icons/web-logo.svg',
    });
    await prisma.$executeRaw`ALTER TABLE store_pages RENAME TO hidden_pages`;
    try {
      for (let i = 0; i < 2; i++)
        expect(await readPages('store', 'en-US')).toEqual([]);
      expect(
        await prisma.footerSection.findUnique({
          where: { id: old.id },
          include: { links: true },
        }),
      ).toEqual(old);
    } finally {
      await prisma.$executeRaw`ALTER TABLE hidden_pages RENAME TO store_pages`;
    }
    expect(await readPages('store', 'en-US')).toHaveLength(1);
    await writePage(
      { ...ref, action: 'withdraw', revision: 2, published: 2 },
      'admin',
    );
    expect(await readPages('store', 'en-US')).toHaveLength(0);
    expect(
      await prisma.storePageVersion.count({ where: { pageId: draft.id } }),
    ).toBe(2);
  });
});
