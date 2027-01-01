const { openFilters } = require('./storefront-search.cjs');
const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base) => {
  await adminSession(db, base, async ({ a: page, ctx }) => {
    const key = 'Quartz';
    const category = await db.category.create({
      data: { name: key, slug: 'quartz' },
    });
    const make = (name, price) =>
      db.product.create({
        data: {
          name: key + name,
          sku: key + name,
          slug: key + name,
          price,
          currency: 'GBP',
          categoryId: category.id,
          status: 'PUBLISHED',
          inventory: { create: { quantity: 5 } },
        },
      });
    const [a, b, missing, blocked] = await Promise.all(
      ['A', 'B', 'Missing', 'Blocked'].map((name, i) =>
        make(name, 10 + i * 10),
      ),
    );
    const variant = (name, price) =>
      db.productVariant.create({
        data: {
          productId: b.id,
          sku: key + name,
          name,
          price,
          inventory: { create: { quantity: 5 } },
        },
      });
    const blue = await variant('Blue', 30),
      green = await variant('Green', 40);
    for (const [countryCode, currency, multiplier] of [
      ['JP', 'JPY', 10],
      ['CN', 'CNY', 1],
    ]) {
      const market = await db.marketConfig.create({
        data: {
          countryCode,
          countryName: countryCode,
          currency,
          taxRate: 0,
          dutyRate: 0,
          insuranceRate: 0,
          quoteTtlSeconds: 60,
          shippingZones: {
            create: { name: key, code: key + countryCode, baseFee: 0 },
          },
        },
      });
      for (const [unit, amount] of [
        [`product:${a.id}`, 80],
        [`product:${blocked.id}`, 1],
        [`variant:${blue.id}`, 45],
        [`variant:${green.id}`, 65],
      ])
        await db.marketPrice.create({
          data: {
            marketId: market.id,
            currency,
            unit,
            revision: 1,
            operator: 'fixture',
            enabled: amount !== 1,
            price: amount * multiplier,
            comparePrice: 90 * multiplier,
          },
        });
    }
    const button = name =>
      page.getByRole('button', { name, exact: true, disabled: false }).first();
    const main = page.locator('main');
    const change = async (country, clears = false) => {
      await button('Shopping preferences').press('Enter');
      await page
        .getByRole('combobox', { name: 'Ship to' })
        .selectOption(country);
      if (clears)
        await page.getByText(/price filters will be cleared/i).waitFor();
      const saved = page.waitForResponse(
        r =>
          r.url().endsWith('/api/shopping-preferences') &&
          r.request().method() === 'PUT',
      );
      await button('Confirm preferences').press('Enter');
      assert.equal((await saved).status(), 200);
      await button('Shopping preferences')
        .getByText(country === 'JP' ? /JP.*JPY/ : /CN.*CNY/)
        .waitFor();
    };
    const list =
      '/products?search=Quartz&category=quartz&sortBy=price&sortOrder=asc&limit=1';
    await page.goto('/en-US');
    const cartReady = () =>
      page.waitForResponse(r => r.url().endsWith('/api/cart') && r.ok());
    await Promise.all([
      cartReady(),
      page.goto(list + '&minPrice=10&maxPrice=25'),
    ]);
    await change('JP', true);
    assert.equal(page.url(), base + list);
    await main
      .getByText(/JPY\s*450/)
      .first()
      .waitFor();
    const sheet = await openFilters(page);
    await sheet.locator('[name=minPrice]').fill('450');
    await sheet.locator('[name=maxPrice]').fill('800');
    await sheet.locator('[name=maxPrice]').press('Enter');
    await page.waitForURL(u => u.searchParams.get('maxPrice') === '800');
    const result = await (
      await ctx.request.get(
        '/api/products' + new URL(page.url()).search,
      )
    ).json();
    assert.equal(result.pagination.total, 2);
    assert.equal(result.data[0].id, b.id);
    assert.equal(Number(result.data[0].price), 450);
    await main.locator('a,button').filter({ hasText: /^2$/ }).last().click();
    await main
      .getByText(/JPY\s*800/)
      .first()
      .waitFor();
    await page.goBack();
    await main.locator(`a[href="/en-US/products/${b.slug}"]`).first().press('Enter');
    await page
      .getByRole('button', { name: /Green.*JPY\s*650/ })
      .first()
      .press('Enter');
    await main
      .getByText(/JPY\s*900/)
      .first()
      .waitFor();
    const realtime = `/api/products/${b.id}/realtime`;
    const live = await (await ctx.request.get(realtime)).json();
    assert.equal(live.data.currency, 'JPY');
    assert.deepEqual(live.data.variants.map(v => v.price).sort(), [450, 650]);
    let release, seen;
    const pending = new Promise(r => (release = r)),
      started = new Promise(r => (seen = r));
    await page.route(
      '**' + realtime,
      async route => {
        const response = await route.fetch();
        seen();
        await pending;
        await route.fulfill({ response }).catch(() => {});
      },
      { times: 1 },
    );
    await Promise.all([cartReady(), page.reload()]);
    await started;
    await change('CN');
    await main
      .getByText(/CNY\s*65\.00/)
      .first()
      .waitFor();
    release();
    await page.waitForLoadState('networkidle');
    assert.doesNotMatch(await main.innerText(), /JPY/);
    await page.goto(`/products/${b.id}?lang=zh-CN&variant=${green.id}`);
    await main
      .getByText(/CNY\s*65\.00/)
      .first()
      .waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole('button', { name: /Blue.*CNY\s*45\.00/ })
      .first()
      .press('Enter');
    for (const path of ['/zh-CN', '/deals']) {
      await page.goto(path);
      await main
        .getByText(/CNY\s*45\.00/)
        .first()
        .waitFor();
      assert.doesNotMatch(
        await main.innerText(),
        /QuartzBlocked|QuartzMissing/,
      );
    }
    assert.equal(
      (
        await ctx.request.post('/api/wishlist', { data: { productId: b.id } })
      ).ok(),
      true,
    );
    await page.goto('/account/wishlist');
    await main
      .getByText(/CNY\s*45\.00/)
      .first()
      .waitFor();
    for (const item of [missing, blocked]) {
      await page.goto(`/products/${item.id}`);
      await main.getByText('当前地区暂无报价').first().waitFor();
      const buy = main
        .getByRole('button', { name: '加入购物车', exact: true })
        .first();
      assert.equal(await buy.isDisabled(), true);
      const detail = await (
        await ctx.request.get(`/api/products/${item.id}`)
      ).json();
      assert.equal(detail.data.price, null);
      assert.equal(detail.data.inStock, false);
      assert.equal(
        await page
          .locator(
            'meta[property="product:price:amount"],meta[name="product:price:amount"]',
          )
          .count(),
        0,
      );
      assert.equal(
        (
          await page
            .locator('script[type="application/ld+json"]')
            .allTextContents()
        )
          .map(s => JSON.parse(s))
          .find(p => p.sku === item.sku).offers,
        undefined,
      );
      assert.doesNotMatch(await main.innerText(), /GBP|CNY\s*0\.00/);
    }
    console.log(
      'PASS catalog prices: reversed prices, filter reset, page 2, SKU, delayed market, Chinese mobile, home, deals, wishlist and denied prices',
    );
  });
};
