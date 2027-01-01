const { openSearch } = require('./storefront-search.cjs');
const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base) =>
  adminSession(db, base, async ({ a, ctx }) => {
    const { user } = await (await ctx.request.get('/api/auth/session')).json();
    const category = await db.category.create({
      data: { name: 'Audio test', slug: 'discovery-audio' },
    });
    const create = (name, sku, currency = 'USD') =>
      db.product.create({
        data: {
          name,
          sku,
          slug: sku,
          currency,
          price: 14,
          categoryId: category.id,
          status: 'PUBLISHED',
          inventory: { create: { quantity: 4 } },
        },
      });
    const phone = await create('iPhone Studio', 'WAVE');
    const red = await create('Wave Red', 'audio-red');
    const blue = await create('Wave Blue', 'audio-blue');
    const bad = await create('Wave Hidden', 'audio-hide');
    const missing = await create('Wave Missing', 'audio-no', 'CHF');
    const withdrawn = await create('Wave Removed', 'audio-out');
    const markets = {};
    for (const countryCode of ['IE', 'AU'])
      markets[countryCode] = await db.marketConfig.create({
        data: {
          countryCode,
          countryName: countryCode,
          currency: 'USD',
          taxRate: 0,
          dutyRate: 0,
          insuranceRate: 0,
          quoteTtlSeconds: 60,
          restrictedProducts: countryCode === 'IE' ? [bad.id] : [phone.id],
          shippingZones: {
            create: { name: 'Audio', code: 'audio-' + countryCode, baseFee: 0 },
          },
        },
      });
    for (const [productId, quantity, receivedMinor] of [
      [red.id, 2, 1400],
      [blue.id, 99, 10],
    ])
      await db.order.create({
        data: {
          orderNumber: 'discover-' + productId,
          userId: user.id,
          marketId: markets.IE.id,
          status: 'CONFIRMED',
          subtotal: 14,
          totalAmount: 14,
          items: {
            create: {
              productId,
              quantity,
              unitPrice: 14,
              totalPrice: 14,
              productSnapshot: {},
            },
          },
          payments: {
            create: {
              paidAt: new Date(),
              status: 'COMPLETED',
              currency: 'USD',
              paymentMethod: 'CREDIT_CARD',
              provider: 'fixture',
              amount: 14,
              receivedMinor,
            },
          },
        },
      });
    const admin = '/api/admin/search-prompts';
    const read = async () => (await ctx.request.get(admin)).json();
    const { revision } = await read();
    const make = (
      target,
      en,
      zh,
      country,
      kind = 'product',
      recommend = false,
    ) => ({
      target,
      en,
      zh,
      country,
      kind,
      recommend,
      enabled: true,
      order: 1,
      zhAliases: '',
      enAliases: '',
    });
    const config = {
      zh: '找商品',
      en: 'Find audio',
      items: [
        make(phone.id, 'iPhone pick', '苹果手机', 'IE'),
        {
          ...make(category.id, 'Headsets', '耳机专区', 'IE', 'category'),
          zhAliases: '耳机,头戴式',
          enAliases: 'earphones,headphones',
        },
        make(category.id, 'Audio picks', '推荐分类', 'IE', 'category', true),
        ...[red, bad, missing, withdrawn].map(p =>
          make(p.id, p.name, p.name, 'IE', 'product', true),
        ),
      ],
    };
    assert.equal(
      (await ctx.request.put(admin, { data: { revision, config } })).status(),
      200,
    );
    await a.goto('/admin/settings');
    await a.getByRole('heading', { name: '搜索提示与热搜' }).waitFor();
    await a.getByLabel('启用搜索联想').check();
    await a.getByRole('button', { name: '保存搜索配置' }).press('Enter');
    await a.getByText('搜索配置已保存').waitFor();
    await db.product.update({
      where: { id: withdrawn.id },
      data: { status: 'DRAFT' },
    });
    const guest = await a
      .context()
      .browser()
      .newContext({ baseURL: base, locale: 'en-US', hasTouch: true });
    try {
      await guest.route('**/*', r =>
        new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
      );
      const page = await guest.newPage();
      page.setDefaultTimeout(9000);
      assert(
        [401, 403].includes(
          (
            await guest.request.put(admin, { data: { revision, config } })
          ).status(),
        ),
      );
      const choose = async (country, locale) =>
        guest.addCookies([
          { name: 'shopping', url: base, value: country + '.USD' },
          { name: 'locale', url: base, value: locale },
        ]);
      await choose('IE', 'en-US');
      const results = async params => {
        const r = await guest.request.get('/api/products', { params });
        assert.equal(r.status(), 200);
        return r.json();
      };
      const search = async params =>
        (await results(params)).data.map(p => p.id);
      const opts = {
        search: 'wave',
        limit: 1,
        sortBy: 'sales',
        sortOrder: 'desc',
      };
      for (let i = 0; i < 2; i++) {
        assert.deepEqual(await search(opts), [phone.id]);
        assert.deepEqual(await search({ ...opts, page: 2 }), [red.id]);
        assert.deepEqual(await search({ ...opts, page: 3 }), [blue.id]);
      }
      assert.deepEqual(await search({ ...opts, sortBy: 'relevance' }), [
        phone.id,
      ]);
      assert.equal(
        (await results({ search: 'earphones' })).pagination.total,
        3,
      );
      await page.goto('/products');
      const field = await openSearch(page);
      const option = name => page.getByRole('option', { name, exact: true });
      let release;
      let held = new Promise(resolve => {
        release = resolve;
      });
      await page.route('**/api/search/suggestions?*', async r => {
        if (new URL(r.request().url()).searchParams.get('q') === 'iph') {
          const response = await r.fetch();
          await held;
          await r.fulfill({ response }).catch(() => {});
        } else await r.continue();
      });
      await field.click();
      await option('iPhone pick').waitFor();
      const first = page.waitForRequest(r =>
        r.url().includes('suggestions?q=iph'),
      );
      await field.fill('iph');
      await first;
      await field.press('Escape');
      release();
      await page.waitForTimeout(350);
      assert.equal(
        await page.getByRole('listbox').count(),
        0,
        'Escape cancels a pending prefix',
      );
      held = new Promise(resolve => {
        release = resolve;
      });
      const delayed = page.waitForRequest(r =>
        r.url().includes('suggestions?q=iph'),
      );
      await field.fill('iph');
      await delayed;
      await field.fill('耳机');
      await option('Headsets').waitFor();
      release();
      await option('Headsets').waitFor();
      await field.press('Escape');
      await page.getByRole('listbox').waitFor({ state: 'hidden' });
      await field.fill('ipho');
      await option('iPhone pick').waitFor();
      await field.press('ArrowDown');
      await field.press('Enter');
      await page.waitForURL('**/products/' + phone.slug);
      await page.goto('/products?search=wave&limit=1');
      await page
        .locator('main')
        .getByRole('combobox', { name: /Sort/ })
        .click();
      await option('Best selling').click();
      await page.waitForURL(/sortBy=sales/);
      await page
        .locator(`main a[href="/en-US/products/${phone.slug}"]`)
        .first()
        .waitFor();
      await page.goto('/products?search=no-matching-phrase');
      await page
        .getByRole('main')
        .getByText('0 products total', { exact: true })
        .waitFor();
      const picks = page.getByRole('region', { name: 'Recommended instead' });
      await picks.getByText('Audio picks').waitFor();
      assert.deepEqual(await picks.getByRole('link').evaluateAll(links => links.map(a => a.getAttribute('aria-label'))), [
        'Audio picks',
        'Wave Red',
      ]);
      assert.equal(
        (await results({ search: 'no-matching-phrase' })).pagination.total,
        0,
      );
      await choose('AU', 'en-US');
      await page.reload();
      assert.equal(await picks.count(), 0);
      assert.deepEqual(await search({ search: 'earphones' }), []);
      assert.equal(
        (
          await (
            await guest.request.get('/api/search/suggestions?q=iph')
          ).json()
        ).items.length,
        0,
      );
      await choose('IE', 'zh-CN');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/products');
      await openSearch(page);
      await field.fill('耳机');
      await option('耳机专区').tap();
      await page.waitForURL('**/products?category=' + category.id);
      const saved = await read();
      saved.config.suggestions = false;
      saved.config.items = saved.config.items.filter(
        i => i.target !== withdrawn.id,
      );
      assert.equal(
        (
          await ctx.request.put(admin, {
            data: { revision: saved.revision, config: saved.config },
          })
        ).status(),
        200,
      );
      await page.goto('/products');
      await openSearch(page);
      await field.click();
      await option('耳机专区').waitFor();
      await field.fill('iph');
      await page.getByRole('listbox').waitFor({ state: 'hidden' });
      await field.fill('');
      await option('苹果手机').waitFor();
      assert.equal(
        (
          await (
            await guest.request.get('/api/search/suggestions?q=iph')
          ).json()
        ).items.length,
        0,
      );
      console.log(
        'Search discovery: scoped prompts, delayed prefix, keyboard, mobile, category alias, zero with separate eligible picks, SKU first, verified sales and disabled OK',
      );
    } finally {
      await guest.close();
    }
  });
