const assert = require('node:assert/strict');
const { createPrisma } = require('../../prisma/client.cjs');
const uri = new URL(process.env.DATABASE_URL);
const segment = uri.pathname.match(
  /^\/yoyo_market_(locale|price|admin|translation|growth|fulfillment|currency|journey)_test$/,
)?.[1];
assert(segment && uri.hostname === '127.0.0.1');
assert.equal(process.env[`YOYO_MARKET_${segment.toUpperCase()}_TEST`], '1');
const base = process.env.AUTH_URL;
assert.match(base, /^http:\/\/127\.0\.0\.1:35\d{3}$/);
assert(!process.env.STRIPE_SECRET_KEY);
const db = createPrisma();
require('tsx/cjs');
const today = new Date();
const windowDates = {
  startsAt: new Date(+today - 60000),
  endsAt: new Date(+today + 3600000),
};
async function fixture(id, adminId) {
  const shelf = await db.product.update({
    where: { id },
    data: {
      name: '白桦书架',
      shortDesc: '可调层板',
      description: '双层',
      metaTitle: '家具新品',
      price: 100,
      sku: 'BIRCH-01',
      slug: 'birch-shelf',
      category: { update: { name: '家具' } },
      variants: {
        create: ['WHITE-01', 'OAK-02'].map((sku, i) => ({
          sku,
          name: i ? '原木' : '白色',
          price: i ? 110 : 100,
          inventory: { create: { quantity: 8 } },
          attributes: { create: { name: '颜色', value: i ? '原木' : '白色' } },
        })),
      },
    },
    include: { variants: { include: { attributes: true } } },
  });
  for (const [kind, entity] of [
    ['product', id],
    ['category', shelf.categoryId],
  ])
    require('node:child_process').execFileSync(process.execPath, [
      '--require',
      'tsx/cjs',
      'scripts/confirm-catalog-source.ts',
      kind,
      entity,
      'zh-CN',
      '--apply',
    ]);
  const white = shelf.variants.find(v => v.sku === 'WHITE-01');
  const market = (countryCode, currency, allowedCurrencies) =>
    db.marketConfig.create({
      data: {
        countryCode,
        countryName: countryCode,
        currency,
        allowedCurrencies,
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: {
          create: {
            name: countryCode,
            code: countryCode,
            baseFee: 0,
            carrierCodes: ['UPS'],
          },
        },
      },
    });
  const us = await market('US', 'USD', ['USD', 'EUR']);
  const cn = await market('CN', 'CNY', ['CNY']);
  const unit = 'variant:' + white.id;
  await db.marketPrice.create({
    data: {
      marketId: cn.id,
      unit,
      currency: 'CNY',
      price: 699,
      enabled: true,
      revision: 1,
      operator: adminId,
    },
  });
  const rate = (target, rate, revision = 1) =>
    db.rateVersion.create({
      data: {
        pair: target + '/USD',
        revision,
        base: 'USD',
        target,
        rate,
        precision: 2,
        adjustment: 0,
        rounding: 'HALF_UP',
        reversible: false,
        ...windowDates,
        source: 'fixture',
        operator: adminId,
      },
    });
  const yuan = await rate('CNY', 7.2);
  await rate('EUR', 0.8);
  const old = await db.order.create({
    data: {
      userId: adminId,
      orderNumber: 'LEGACY-01',
      currency: 'USD',
      subtotal: 12,
      totalAmount: 12,
      items: {
        create: {
          quantity: 1,
          unitPrice: 12,
          totalPrice: 12,
          productSnapshot: { name: '旧书架' },
        },
      },
    },
    include: { items: true },
  });
  assert.equal(Number(white.price), 100, `${segment}: same SKU base USD`);
  return { shelf, white, unit, us, cn, rate, yuan, old };
}
require('./admin-session.cjs')(
  db,
  base,
  async ({ a, id, ctx, email, localOnly }) => {
    const admin = await db.user.findUniqueOrThrow({ where: { email } });
    const sample = await fixture(id, admin.id);
    const { shelf, white, unit, us, cn, yuan, rate, old } = sample;
    const guest = await ctx
      .browser()
      .newContext({ baseURL: base, locale: 'en-US', hasTouch: true });
    guest.setDefaultTimeout(9000);
    await guest.route('**/*', localOnly);
    const p = await guest.newPage();
    const api = ctx.request,
      buyer = guest.request;
    const go = path => p.goto(path, { waitUntil: 'domcontentloaded' });
    // Locale and destination are varied independently, not inferred from one another.
    const visit = async (mobile, country, zh = mobile) => {
      await p.setViewportSize({ width: mobile ? 390 : 1280, height: 850 });
      await guest.addCookies([
        { name: 'locale', value: zh ? 'zh-CN' : 'en-US', url: base },
        {
          name: 'shopping',
          value: country === 'CN' ? 'CN.CNY' : 'US.USD',
          url: base,
        },
      ]);
      await go(zh ? '/zh-CN' : '/en-US');
    };
    const fetchData = async path => {
      const r = await buyer.get(path);
      assert.equal(r.status(), 200, path);
      return (await r.json()).data;
    };
    const detail = '/api/products/' + id;
    const getPrice = async (market, currency) =>
      (await fetchData(`${detail}?marketId=${market.id}&currency=${currency}`))
        .marketPrices[unit];
    for (const [m, c, value] of [
      [cn, 'CNY', '699.00'],
      [us, 'USD', '100.00'],
      [us, 'EUR', '80.00'],
    ])
      assert.equal((await getPrice(m, c)).amount, value);
    assert.equal((await buyer.get('/api/admin/analytics')).status(), 401);
    assert.equal((await api.get('/api/admin/analytics')).status(), 200);
    for (const locale of ['zh-CN', 'en-US'])
      await db.serviceRelease.create({
        data: {
          scope: 'store',
          slug: 'returns',
          locale,
          approved:
            locale === 'zh-CN'
              ? ['测试条件', '测试流程']
              : ['Fixture terms', 'Fixture process'],
          publishedVersion: 1,
          revision: 2,
          source: 'test',
        },
      });
    const checkHistory = async () =>
      assert.deepEqual(
        await db.order.findUniqueOrThrow({
          where: { id: old.id },
          include: { items: true },
        }),
        old,
      );
    const main = p.getByRole('main');
    // Author translations in the existing editor and publish the name through review.
    const resource = 'product:' + id;
    const save = async (kind, key, changes) => {
      const endpoint = `/api/admin/catalog-translations?kind=${kind}&id=${key}&locale=en-US`;
      const { revision } = await (await api.get(endpoint)).json();
      const r = await api.put(endpoint, {
        data: { changes, revision, published: true },
      });
      assert.equal(r.status(), 200, await r.text());
    };
    // Publish the reviewed name before optional fields (D2 identity gate).
    const endpoint = '/api/admin/translations?locale=en-US';
    const scan = async () =>
      (await (await api.get(endpoint)).json()).rows.filter(
        r => r.resource === resource,
      );
    const row = async () => (await scan()).find(r => r.field === 'name');
    const review = async action => {
      const { key, revision } = await row();
      const r = await api.post('/api/admin/translations/review', {
        data: { action, locale: 'en-US', fields: [{ key, revision }] },
      });
      assert.equal(r.status(), 200);
      assert.equal((await r.json()).results[0].error, undefined);
    };
    const { key, revision } = await row();
    const draftResponse = await api.post(endpoint, {
      data: { key, revision, action: 'draft', text: 'Birch Bookcase' },
    });
    assert.equal(draftResponse.status(), 200, await draftResponse.text());
    await review('approve');
    assert.notEqual((await fetchData(detail)).name, 'Birch Bookcase');
    await review('publish');
    assert.equal((await row()).status, 'published');
    await a.goto('/admin/products');
    await a.getByRole('button', { name: '编辑商品 白桦书架' }).press('Enter');
    await a
      .getByRole('button', { name: '编辑译文', exact: true })
      .press('Enter');
    await a
      .getByLabel('搜索别名（仅用于检索） · en-US', { exact: true })
      .fill('shelving');
    await a.getByLabel('卖点 · en-US', { exact: true }).fill('Adjustable');
    const published = a.waitForResponse(
      r =>
        r.url().includes('/catalog-translations') &&
        r.request().method() === 'PUT',
    );
    await a
      .getByRole('button', { name: '发布译文', exact: true })
      .press('Enter');
    assert.equal((await published).status(), 200);
    await save('category', shelf.categoryId, [
      {
        resource: 'category:' + shelf.categoryId,
        field: 'name',
        text: 'Furniture',
      },
    ]);
    await save(
      'product',
      id,
      shelf.variants.flatMap(v => [
        {
          resource: 'variant:' + v.id,
          field: 'name',
          text: v.id === white.id ? 'White' : 'Oak',
        },
        {
          resource: 'attribute:' + v.attributes[0].id,
          field: 'value',
          text: v.id === white.id ? 'White' : 'Oak',
        },
      ]),
    );
    if (segment === 'translation') {
      await a.goto('/admin/translations');
      await a
        .getByRole('searchbox', { name: /资源筛选|Filter resources/ })
        .fill(resource);
      const fields = (await scan()).filter(r =>
        ['name', 'shortDesc', 'description', 'metaTitle'].includes(r.field),
      );
      assert.equal(fields.length, 4);
      assert.equal(fields.filter(r => r.status === 'published').length, 2);
    }
    // Only the target market may see the published module.
    const releases = '/api/admin/home-config/releases';
    const release = async data => {
      const r = await api.post(releases, { data });
      assert.equal(r.status(), 200, await r.text());
      return r.json();
    };
    const draft = await release({
      action: 'save',
      scope: 'US',
      ...windowDates,
      modules: [
        {
          id: 'shelf',
          type: 'brand-showcase',
          enabled: true,
          order: 1,
          config: {
            confirmed: true,
            title: 'Birch week',
            linkUrl: '/products/' + id,
          },
        },
      ],
    });
    const publish = {
      action: 'publish',
      id: draft.id,
      revision: draft.revision,
    };
    assert.equal((await buyer.post(releases, { data: publish })).status(), 401);
    await visit(false, 'US');
    assert.doesNotMatch(await main.innerText(), /Birch week/);
    await release(publish);
    if (segment === 'locale') {
      await a.goto('/admin/settings');
      await a.getByLabel('中文搜索提示').fill('搜书架');
      await a.getByLabel('英文搜索提示').fill('Find shelves');
      await a.getByRole('button', { name: '添加热搜' }).press('Enter');
      const g = a.getByRole('group', { name: /热搜项/ }).last();
      await g.getByLabel('目标类型').selectOption('keyword');
      await g.getByLabel('查询词').fill('BIRCH');
      await g.getByLabel('中文名称').fill('本周书架');
      await g.getByLabel('英文名称').fill('Featured shelves');
      await a.getByRole('button', { name: '保存搜索配置' }).press('Enter');
      await a.getByText('搜索配置已保存').waitFor();
    }
    for (const mobile of [true, false])
      for (const zh of [true, false])
        for (const country of ['CN', 'US']) {
          await visit(mobile, country, zh);
          if (country === 'CN')
            assert.doesNotMatch(await main.innerText(), /Birch week/);
          else await main.getByText('Birch week', { exact: true }).waitFor();
          const item = await fetchData(detail);
          assert.equal(item.name, zh ? '白桦书架' : 'Birch Bookcase');
          assert.equal(
            item.variants.find(v => v.id === white.id).name,
            zh ? '白色' : 'White',
          );
          for (const term of ['bookcase', '书架', 'shelving'])
            assert.deepEqual(
              (
                await fetchData(
                  '/api/products?search=' + encodeURIComponent(term),
                )
              ).map(x => x.id),
              [id],
            );
          if (segment === 'locale') {
            if (mobile)
              await p
                .getByRole('button', {
                  name: zh ? '搜索' : 'Search',
                  exact: true,
                })
                .first()
                .tap();
            const input = p.locator('form[role=search]:visible input');
            await input.click();
            assert.equal(
              await input.getAttribute('placeholder'),
              zh ? '搜书架' : 'Find shelves',
            );
            await p
              .getByRole('option', {
                name: zh ? '本周书架' : 'Featured shelves',
              })
              .click();
            await p.waitForURL('**/products?search=BIRCH');
            await main
              .locator('a[href$="/products/birch-shelf"]')
              .first()
              .waitFor();
          }
        }
    if (segment === 'price') {
      const res = await api.put('/api/admin/market-prices', {
        data: {
          marketId: cn.id,
          productId: id,
          unit,
          currency: 'CNY',
          price: null,
          comparePrice: null,
          enabled: true,
          revision: 1,
        },
      });
      assert.equal(res.status(), 200, await res.text());
      assert.equal((await getPrice(cn, 'CNY')).amount, '720.00');
      await db.rateVersion.update({
        where: { id: yuan.id },
        data: { endsAt: new Date(+today - 1000) },
      });
      assert.equal((await getPrice(cn, 'CNY')).reason, 'EXPIRED');
      await rate('CNY', 7.2, 2);
      assert.equal((await getPrice(cn, 'CNY')).amount, '720.00');
    }
    if (segment === 'growth') {
      const map = await (await buyer.get('/sitemap.xml')).text();
      assert.match(map, /en-US\/products\/birch-shelf/);
      assert.match(map, /zh-CN\/products\/birch-shelf/);
      assert.equal(
        (await buyer.get('/en-US/products/not-a-valid-shelf')).status(),
        404,
      );
      assert.equal((await go('/en-US/products/' + id)).status(), 200);
      await main
        .getByRole('heading', { name: 'Birch Bookcase' })
        .first()
        .waitFor();
      await go('/en-US/products/birch-shelf');
      assert.match(
        await p.locator('link[rel=canonical]').getAttribute('href'),
        /en-US\/products\/birch-shelf$/,
      );
      assert.equal(await db.shoppingEvent.count(), 0);
    }
    await checkHistory();
    console.log(
      segment,
      '8 locale × market × viewport checks, US USD 100/EUR 80, CN CNY 699, published bookcase, scoped layout and anonymous denial',
    );
    if (!['locale', 'currency', 'fulfillment', 'journey'].includes(segment))
      return;
    await require('./market-purchase.cjs')({
      db,
      base,
      a,
      p,
      admin,
      id,
      white,
      us,
      rate,
      segment,
      save,
      fetchData,
      checkHistory,
      windowDates,
    });
  },
).finally(async () => {
  await db.$disconnect();
  await require('../../src/lib/prisma').prisma.$disconnect();
});
