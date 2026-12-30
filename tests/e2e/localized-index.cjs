const assert = require('node:assert/strict');
module.exports = async (db, base, browser) => {
  const product = await db.product.create({
    data: {
      name: 'Trail bag',
      sku: 'TRAIL',
      slug: 'trail',
      price: 29,
      currency: 'USD',
      status: 'PUBLISHED',
      inventory: { create: { quantity: 3 } },
      images: { create: { url: '/icons/web-icon.svg' } },
      category: {
        create: { slug: 'trail-gear', name: 'Gear', image: '/gear.png' },
      },
    },
  });
  const keys = ['product:' + product.id, 'category:' + product.categoryId];
  const langs = ['en-US', 'zh-CN'];
  for (const locale of langs) {
    const zh = locale === 'zh-CN';
    await db.catalogTranslation.createMany({
      data: [
        [keys[0], 'name', zh ? '徒步包' : 'Trail pack'],
        [keys[0], 'metaTitle', zh ? '轻量徒步包' : 'Light trail pack'],
        [keys[0], 'metaDesc', zh ? '全天徒步' : 'Day hiking'],
        [keys[1], 'name', zh ? '装备' : 'Equipment'],
        [keys[1], 'description', zh ? '户外装备' : 'Outdoor gear'],
      ].map(([resource, field, text]) => ({
        resource,
        field,
        text,
        locale,
        published: true,
        sourceVersion: 'fixture',
      })),
    });
    await db.storePage.create({
      data: {
        scope: 'store',
        slug: 'packing',
        locale,
        published: 1,
        versions: {
          create: {
            version: 1,
            title: zh ? '装包指南' : 'Packing guide',
            body: zh ? '行前检查' : 'Before departure',
            image: zh ? '/zh.png' : '/en.png',
            alt: 'Packing',
            header: true,
            footer: true,
            order: 1,
            author: 'fixture',
          },
        },
      },
    });
  }
  await db.storePage.create({
    data: { scope: 'store', slug: 'pending-page', locale: 'en-US' },
  });
  const market = await db.marketConfig.create({
    data: {
      countryCode: 'JP',
      countryName: 'Japan',
      currency: 'JPY',
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 60,
      shippingZones: { create: { name: 'JP', code: 'seo-jp', baseFee: 0 } },
    },
  });
  await db.marketPrice.create({
    data: {
      unit: keys[0],
      marketId: market.id,
      currency: 'JPY',
      enabled: true,
      price: 4217,
      operator: 'test',
      revision: 1,
    },
  });
  const ctx = await browser.newContext({
    baseURL: base,
    locale: 'zh-CN',
    hasTouch: true,
  });
  ctx.setDefaultTimeout(9000);
  await ctx.route('**/*', r =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  try {
    const page = await ctx.newPage();
    const map = async () => (await ctx.request.get('/sitemap.xml')).text();
    const xml = await map();
    assert.doesNotMatch(xml, /pending-page|\?search|\?lang|\/cart|\/account/);
    const attr = (selector, name = 'content') =>
      page.locator(selector).getAttribute(name);
    const hidden = async () =>
      assert.match(await attr('meta[name=robots]'), /noindex/);
    const json = async () =>
      JSON.parse(
        await page
          .getByRole('main')
          .locator('script[type="application/ld+json"]')
          .textContent(),
      );
    for (const locale of langs) {
      const zh = locale === 'zh-CN';
      await page.setViewportSize({ width: zh ? 390 : 1280, height: 844 });
      for (const [path, title, desc, image, heading] of [
        [
          'products/trail',
          zh ? '轻量徒步包' : 'Light trail pack',
          zh ? '全天徒步' : 'Day hiking',
          '/icons/web-icon.svg',
          zh ? '徒步包' : 'Trail pack',
        ],
        [
          'categories/trail-gear',
          zh ? '装备' : 'Equipment',
          zh ? '户外装备' : 'Outdoor gear',
          '/gear.png',
        ],
        [
          'pages/packing',
          zh ? '装包指南' : 'Packing guide',
          zh ? '行前检查' : 'Before departure',
          zh ? '/zh.png' : '/en.png',
        ],
      ]) {
        const url = `${base}/${locale}/${path}`;
        assert.ok(xml.includes(`<loc>${url}</loc>`), url);
        const res = await page.goto(url);
        assert.equal(res.status(), 200);
        await page
          .getByRole('heading', { name: heading || title, exact: true })
          .first()
          .waitFor();
        assert.equal(await attr('html', 'lang'), locale);
        assert.equal(await attr('link[rel=canonical]', 'href'), url);
        assert.equal(await attr('meta[property="og:title"]'), title);
        assert.equal(await attr('meta[property="og:description"]'), desc);
        assert.equal(await attr('meta[property="og:image"]'), base + image);
        assert.doesNotMatch(await attr('meta[name=robots]'), /noindex/);
        for (const target of langs)
          assert.equal(
            await attr(`link[hreflang="${target}"]`, 'href'),
            `${base}/${target}/${path}`,
          );
        if (heading) {
          const data = await json();
          assert.equal(data.name, heading);
          assert.equal(data.offers.price, 29);
          assert.equal(data.offers.priceCurrency, 'USD');
          assert.equal(data.url, url);
        }
        if (!zh && path.startsWith('categories')) {
          await page
            .getByRole('main')
            .getByRole('link', { name: heading || 'Trail pack', exact: true })
            .first()
            .press('Enter');
          await page.waitForURL(base + '/en-US/products/trail');
        }
      }
    }
    const path = '/en-US/products/trail';
    await db.systemSettings.upsert({
      where: { id: 'global' },
      create: {
        id: 'global',
        defaultLanguage: 'zh-CN',
        languageDirectory: [
          { code: 'zh-CN', state: 'published' },
          { code: 'en-US', state: 'disabled' },
        ],
      },
      update: {
        defaultLanguage: 'zh-CN',
        languageDirectory: [
          { code: 'zh-CN', state: 'published' },
          { code: 'en-US', state: 'disabled' },
        ],
      },
    });
    assert.doesNotMatch(await map(), /\/en-US\//);
    const disabled = await ctx.request.get(path, { maxRedirects: 1 });
    assert.equal(disabled.url(), base + '/zh-CN/products/trail');
    await db.systemSettings.update({
      where: { id: 'global' },
      data: {
        defaultLanguage: 'en-US',
        languageDirectory: langs.map(code => ({ code, state: 'published' })),
      },
    });
    for (const url of [
      '/en-US/products?search=TRAIL',
      path + '?preview=1',
      '/cart',
    ]) {
      await page.goto(url);
      await hidden();
    }
    await ctx.addCookies([{ name: 'shopping', value: 'JP.JPY', url: base }]);
    await page.goto(path);
    await hidden();
    await page
      .getByRole('main')
      .getByText(/JPY\s*4,?217/)
      .first()
      .waitFor();
    assert.equal((await json()).offers, undefined);
    assert.equal(
      await page.locator('meta[name="product:price:amount"]').count(),
      0,
    );
    assert.equal(await map(), xml);
    await ctx.clearCookies();
    await page.goto(path);
    assert.equal((await json()).offers.price, 29);
    await db.product.update({ where: { id: product.id }, data: { price: 0 } });
    await page.reload();
    assert.equal((await json()).offers, undefined);
    await db.catalogTranslation.updateMany({
      where: { locale: 'en-US', resource: { in: keys } },
      data: { published: false },
    });
    await db.storePage.updateMany({
      where: { slug: 'packing', locale: 'en-US' },
      data: { published: null },
    });
    const after = await map();
    for (const slug of [
      'products/trail',
      'categories/trail-gear',
      'pages/packing',
    ]) {
      assert.ok(!after.includes('/en-US/' + slug));
      assert.ok(after.includes('/zh-CN/' + slug));
    }
    await page.goto(path);
    await hidden();
    assert.equal(await page.locator('link[hreflang="en-US"]').count(), 0);
    assert.equal(
      await attr('link[rel=canonical]', 'href'),
      base + '/zh-CN/products/trail',
    );
    await db.product.update({
      where: { id: product.id },
      data: { status: 'ARCHIVED' },
    });
    assert.ok(!(await map()).includes('/products/trail'));
    const gone = await ctx.request.get(path);
    assert.equal(gone.status(), 404);
    assert.equal(gone.headers()['x-robots-tag'], 'noindex');
    await require('./admin-session.cjs')(
      db,
      base,
      async ({ ctx: editor, id }) => {
        const endpoint = `/api/admin/catalog-translations?kind=product&id=${id}&locale=en-US`;
        const row = await db.product.findUniqueOrThrow({ where: { id } });
        const slug = `/en-US/products/${row.slug}`;
        for (const text of ['Temporary title', '']) {
          const { revision } = await (
            await editor.request.get(endpoint)
          ).json();
          const r = await editor.request.put(endpoint, {
            data: {
              revision,
              published: true,
              changes: [{ resource: 'product:' + id, field: 'name', text }],
            },
          });
          assert.equal(r.status(), 200);
          assert.equal(
            (await map()).includes(slug),
            !!text,
            'Clearing the last published name cannot reindex that translation',
          );
        }
      },
    );
    console.log(
      'Public indexing: bilingual titles, images, reciprocal paths, desktop + mobile, USD 29 / private JPY 4217 / USD 29, no offer, withdrawal and archive OK',
    );
  } finally {
    await ctx.close();
  }
};
