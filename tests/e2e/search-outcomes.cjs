const { openSearch } = require('./storefront-search.cjs');
const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base) =>
  adminSession(db, base, async ({ a, ctx, id, localOnly }) => {
    const report = async (params = {}) => {
      const r = await ctx.request.get('/api/admin/analytics', { params });
      assert.equal(r.status(), 200);
      return (await r.json()).data.search;
    };
    const before = await report();
    assert.equal(
      before?.rate,
      null,
      'Empty consented sample has no denominator',
    );
    const product = await db.product.update({
      where: { id },
      data: { name: 'Cobalt Bowl', sku: 'cobalt-test' },
    });
    for (const countryCode of ['IE', 'AU'])
      await db.marketConfig.upsert({
        where: { countryCode },
        update: {},
        create: {
          countryCode,
          countryName: countryCode,
          currency: 'USD',
          taxRate: 0,
          dutyRate: 0,
          insuranceRate: 0,
          quoteTtlSeconds: 60,
          shippingZones: {
            create: {
              name: 'Search',
              code: 'search-' + countryCode,
              baseFee: 0,
            },
          },
        },
      });
    // Use the normal save path to invalidate cached prompts from prior cases.
    const prompts = '/api/admin/search-prompts';
    const { revision } = await (await ctx.request.get(prompts)).json();
    const config = { items: [], en: '', zh: '', suggestions: true };
    assert.equal(
      (await ctx.request.put(prompts, { data: { revision, config } })).status(),
      200,
    );
    const guest = await a
      .context()
      .browser()
      .newContext({ baseURL: base, locale: 'en-US' });
    try {
      await guest.route('**/*', localOnly);
      const page = await guest.newPage();
      page.setDefaultTimeout(9000);
      const events = '/api/shopping-events';
      const observed = [];
      const event = r =>
        r.url().endsWith(events) && r.method() === 'POST'
          ? r.postDataJSON()
          : null;
      page.on('request', r => {
        if (['search', 'result-click'].includes(event(r)?.kind))
          observed.push(event(r));
      });
      const wait = kind =>
        page.waitForResponse(r => event(r.request())?.kind === kind, {
          timeout: 9000,
        });
      const choose = async (country, locale) =>
        guest.addCookies([
          { name: 'locale', value: locale, url: base },
          { name: 'shopping', value: country + '.USD', url: base },
        ]);
      await choose('IE', 'en-US');
      await page.goto('/products');
      async function submit(term, record = true, field) {
        field ??= await openSearch(page);
        await field.fill(term);
        const done = record ? wait('search') : null;
        await field.press('Enter');
        await page.waitForURL(url => url.searchParams.get('search') === term);
        if (done) {
          const r = await done;
          assert.equal(r.status(), 204, await r.text());
        }
      }
      const legacy = await guest.request.post(events, {
        data: { consent: true },
      });
      assert.equal(legacy.status(), 204);
      assert.equal(
        (
          await guest.request.post(events, { data: { kind: 'search' } })
        ).status(),
        403,
        'old shopping-only consent cannot collect search terms',
      );
      await guest.request.delete(events);
      await submit('ignored', false);
      await page.getByRole('main').getByText('0 products total').waitFor();
      assert.equal(observed.length, 0);
      assert(
        [401, 403].includes(
          (await guest.request.get('/api/admin/analytics')).status(),
        ),
      );
      await page
        .getByRole('button', { name: /Allow anonymous shopping/ })
        .click();
      await page.getByRole('button', { name: /Stop analytics/ }).waitFor();
      await (await openSearch(page)).fill('cob');
      await page.getByRole('option', { name: 'Cobalt Bowl' }).waitFor();
      assert.equal(observed.length, 0);
      await submit(
        'Cobalt',
        true,
        page.locator('form[role=search]:visible input'),
      );
      const clicked = wait('result-click');
      await page.locator(`main a[href="/en-US/products/${product.slug}"]`).first().click();
      assert.equal((await clicked).status(), 204);
      const replay = data => guest.request.post(events, { data });
      for (const body of observed)
        assert.equal((await replay(body)).status(), 204);
      assert.equal(
        (
          await replay({ ...observed[0], term: 'name@example.invalid' })
        ).status(),
        400,
      );
      assert.equal(
        (
          await replay({
            ...observed[0],
            action: require('node:crypto').randomUUID(),
            hits: 99,
          })
        ).status(),
        409,
      );
      await page.goto('/products');
      await submit('bowlspecial');
      await page.reload();
      await page.getByRole('main').getByText('0 products total').waitFor();
      await choose('AU', 'zh-CN');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/products');
      await submit('Bowl');
      const data = await report();
      assert.equal(data.total, 3);
      assert.equal(data.empty, 1);
      assert.equal(data.rate, 1 / 3);
      assert.equal(data.clicks, 1);
      assert.deepEqual(data.groups.map(g => g.market).sort(), [
        'AU',
        'IE',
        'IE',
      ]);
      assert.equal(
        (await report({ from: '2000-01-01', to: '2000-01-02' })).rate,
        null,
      );
      await db.$transaction(
        async tx => {
          await tx.$executeRaw`LOCK TABLE catalog_translations IN ACCESS EXCLUSIVE MODE`;
          const input = await openSearch(page);
          await input.fill('failedquery');
          await input.press('Enter');
          await page
            .getByRole('main')
            .getByRole('button', { name: /加载失败|重试/ })
            .waitFor();
        },
        { timeout: 20000 },
      );
      assert.equal(observed.length, 4);
      await submit('name@example.invalid', false);
      await page
        .getByRole('main')
        .getByText(/共 0 个商品/)
        .waitFor();
      assert.equal(observed.length, 4);
      await a.goto('/admin/analytics');
      const panel = a.getByRole('region', {
        name: /Search analytics|搜索统计/,
      });
      await panel.getByText(/1 \/ 3 · 33.3%/).waitFor();
      await panel
        .getByRole('combobox', { name: /搜索市场|Search market/ })
        .selectOption('IE');
      await panel.getByText(/1 \/ 2 · 50.0%/).waitFor();
      await panel
        .getByRole('link', { name: /补充同义词|Add synonym/ })
        .press('Enter');
      await a.getByRole('button', { name: '带入同义词' }).press('Enter');
      const group = a.getByRole('group', { name: /热搜项/ }).last();
      assert.equal(
        await group.getByLabel('英文别名').inputValue(),
        'bowlspecial',
      );
      await group.getByLabel('目标类型').selectOption('product');
      await group.getByLabel('选择目标').selectOption(id);
      await group.getByLabel('英文名称').fill('Cobalt collection');
      await a.getByRole('button', { name: '保存搜索配置' }).click();
      await a.getByText('搜索配置已保存').waitFor();
      await choose('IE', 'en-US');
      await page.goto('/products?search=bowlspecial');
      await page.locator(`main a[href="/en-US/products/${product.slug}"]`).first().waitFor();
      assert.equal((await report()).empty, 1);
      await page.route('**/api/shopping-events', r =>
        event(r.request())?.kind === 'search' ? r.abort() : r.continue(),
      );
      await submit('Cobalt', false);
      await page.locator(`main a[href="/en-US/products/${product.slug}"]`).first().waitFor();
      assert.equal((await report()).total, 3);
      await page.getByRole('button', { name: /Stop analytics/ }).click();
      await page
        .getByRole('button', { name: /Allow anonymous shopping/ })
        .waitFor();
      assert.equal((await report()).total, 0);
      assert.equal(await db.searchClick.count(), 0);
      assert.equal((await replay(observed[0])).status(), 403);
      await submit('Bowl', false);
      await page.locator(`main a[href="/en-US/products/${product.slug}"]`).first().waitFor();
      assert.equal((await report()).total, 0);
      console.log(
        'Search outcomes: opt-in, 3 searches, 1 miss, click, dedup, IE/AU, privacy, alias repair, receiver failure, withdrawal and continued shopping OK',
      );
    } finally {
      await guest.close();
    }
  });
