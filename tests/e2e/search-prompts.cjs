const { openSearch } = require('./storefront-search.cjs');
const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');
const checkHighlight = require('./dropdown-highlight.cjs');

module.exports = async (db, base, browser) => {
  const item = await db.product.create({
    data: {
      name: 'Studio Pods',
      sku: 'STUDIO-BT',
      slug: 'studio-bt',
      price: 30,
      status: 'PUBLISHED',
      category: { create: { name: '蓝牙耳机', slug: 'audio-bt' } },
    },
  });
  // A fast Enter can submit before the client has hydrated. The native URL must also carry the term.
  const early = await browser.newPage({
    baseURL: base,
    javaScriptEnabled: false,
  });
  await early.route('**/*', r =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  await early.goto('/en-US');
  const header = early.locator('form[role=search]:visible input');
  await header.fill('STUDIO-BT');
  await Promise.all([
    early.waitForURL('**/products?search=STUDIO-BT', { timeout: 5000 }),
    header.press('Enter'),
  ]);
  const submitted = early.url();
  await early.close();
  // The streamed results page requires JS; replay the native URL with scripts enabled.
  const results = await browser.newPage();
  await results.route('**/*', r =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  await results.goto(submitted);
  await results
    .locator(`main a[href$="/products/${item.slug}"]`)
    .first()
    .waitFor();
  await results.close();
  await adminSession(db, base, async ({ a, ctx }) => {
    await a.goto('/admin/settings');
    await a.getByRole('heading', { name: '搜索提示与热搜' }).waitFor();
    const search = a.getByRole('textbox', { name: /后台搜索|Admin search/ });
    await search.fill('设置');
    const settings = a
      .locator('header')
      .getByRole('button', { name: /设置|settings/i });
    await settings.nth(1).waitFor();
    await search.press('ArrowDown');
    await checkHighlight(settings, settings.nth(1), settings.first());
    await search.press('Escape');
    await a.getByLabel('中文搜索提示').fill('搜耳机');
    await a.getByLabel('英文搜索提示').fill('Find headphones');
    const add = async (kind, target, zh, en, alias, order) => {
      await a.getByRole('button', { name: '添加热搜' }).press('Enter');
      const group = a.getByRole('group', { name: /热搜项/ }).last();
      await group.getByLabel('目标类型').selectOption(kind);
      if (kind === 'keyword') await group.getByLabel('查询词').fill(target);
      else await group.getByLabel('选择目标').selectOption(target);
      await group.getByLabel('中文名称').fill(zh);
      await group.getByLabel('英文名称').fill(en);
      await group.getByLabel('英文别名').fill(alias);
      await group.getByLabel('排序').fill(String(order));
    };
    await add(
      'product',
      item.id,
      '录音室款',
      'Studio edition',
      'audio-special',
      2,
    );
    await add(
      'category',
      item.categoryId,
      '蓝牙耳机',
      'Bluetooth Headphones',
      'wireless-sound',
      1,
    );
    await add(
      'keyword',
      'STUDIO-BT',
      '本周推荐',
      'Weekly pick',
      'editors-pick',
      3,
    );
    await a.getByRole('button', { name: '保存搜索配置' }).press('Enter');
    await a.getByText('搜索配置已保存').waitFor();
    const endpoint = '/api/admin/search-prompts';
    const { revision, config } = await (await ctx.request.get(endpoint)).json();
    const put = async (rev, settings) =>
      (
        await ctx.request.put(endpoint, {
          data: { revision: rev, config: settings },
        })
      ).status();
    assert.equal(await put(0, config), 409);
    const invalid = structuredClone(config);
    invalid.items[1].target = 'absent-id';
    assert.equal(await put(revision, invalid), 400);
    const pages = [];
    for (const mobile of [false, true]) {
      const locale = mobile ? 'zh-CN' : 'en-US';
      const page = await browser.newPage({
        baseURL: base,
        locale,
        hasTouch: mobile,
        viewport: { width: mobile ? 390 : 1280, height: 850 },
      });
      pages.push(page);
      page.setDefaultTimeout(8000);
      const forbidden = [];
      await page.route('**/*', r => {
        const u = new URL(r.request().url());
        if (u.pathname.startsWith('/api/admin/')) forbidden.push(u.pathname);
        return u.origin === base ? r.continue() : r.abort();
      });
      assert.equal((await page.request.get(endpoint)).status(), 401);
      assert.equal(
        (
          await page.request.put(endpoint, { data: { revision, config } })
        ).status(),
        401,
      );
      const open = async list => {
        await page.goto(list ? '/products' : '/' + locale, {
          waitUntil: 'domcontentloaded',
        });
        const input = await openSearch(page);
        await input.click();
        assert.equal(
          await input.getAttribute('placeholder'),
          mobile ? '搜耳机' : 'Find headphones',
        );
        return input;
      };
      const labels = mobile
        ? ['蓝牙耳机', '录音室款', '本周推荐']
        : ['Bluetooth Headphones', 'Studio edition', 'Weekly pick'];
      const destinations = [
        `/products?category=${item.categoryId}`,
        `/products/${item.slug}`,
        '/products?search=STUDIO-BT',
      ];
      for (const [i, path] of destinations.entries()) {
        const input = await open(i === 1);
        const options = page.getByRole('listbox').getByRole('option');
        await options.first().waitFor();
        assert.deepEqual(await options.allTextContents(), labels);
        if (mobile) await options.nth(i).tap();
        else {
          await input.press('ArrowDown');
          await checkHighlight(options, options.nth(1), options.first());
          await input.press('Escape');
          await page.getByRole('listbox').waitFor({ state: 'hidden' });
          for (let n = 0; n <= i; n++) await input.press('ArrowDown');
          await input.press('Enter');
        }
        await page.waitForURL(base + '/' + locale + path);
        await page.reload({ waitUntil: 'domcontentloaded' });
        assert.equal(page.url(), base + '/' + locale + path);
        await page
          .locator('main')
          .getByText('Studio Pods', { exact: true }).filter({ visible: true })
          .first()
          .waitFor();
      }
      if (!mobile) {
        await page.goto(destinations[0]);
        for (const [current, next, prompt, label] of [
          ['Change language', /中文/, '搜耳机', '蓝牙耳机'],
          ['切换语言', /English/, 'Find headphones', 'Bluetooth Headphones'],
        ]) {
          await page
            .getByRole('button', { name: current, exact: true })
            .press('Enter');
          const target = page.getByRole('menuitem', { name: next });
          const languages = page.getByRole('menuitem');
          await checkHighlight(
            languages,
            target,
            page.locator('[role=menuitem][aria-current=true]'),
          );
          await target.press('Enter');
          await page.locator('[role=menu]').waitFor({ state: 'detached' });
          const field = page.locator('header').getByPlaceholder(prompt);
          await field.click();
          await page.getByRole('option', { name: label }).waitFor();
          assert.equal(page.url(), base + destinations[0]);
          await field.press('Escape');
        }
      }
      const input = await open(true);
      await input.fill('audio-special');
      await input.press('Enter');
      await page.waitForURL(/search=audio-special/);
      await page
        .locator(`main a[href$="/products/${item.slug}"]`)
        .first()
        .waitFor();
      for (const term of ['wireless-sound', 'editors-pick', 'audio-special']) {
        const res = await (
          await page.request.get('/api/products?search=' + term)
        ).json();
        assert.deepEqual(
          res.data.map(p => p.id),
          [item.id],
        );
      }
      assert.deepEqual(forbidden, []);
      console.log(
        locale,
        'localized prompts, target URLs, reload, aliases, no admin requests OK',
      );
    }
    await a.reload();
    const rows = a.getByRole('group', { name: /热搜项/ });
    await rows.nth(1).getByLabel('启用').uncheck();
    await rows.nth(2).getByLabel('英文名称').fill('');
    await a.getByText('缺少英文名称').waitFor();
    await a.getByRole('button', { name: '保存搜索配置' }).click();
    await a.getByText('搜索配置已保存').waitFor();
    await db.product.update({
      where: { id: item.id },
      data: { status: 'ARCHIVED' },
    });
    const [en, zh] = pages;
    for (const page of pages) {
      // Isolate the configured hot terms from this tab's personal search history.
      await page.evaluate(() => {
        for (const k of Object.keys(sessionStorage))
          if (k.startsWith('search:recent:')) sessionStorage.removeItem(k);
      });
    }
    await en.goto('/en-US');
    await en.locator('form[role=search]:visible input').click();
    assert.equal(await en.getByRole('listbox').count(), 0);
    await zh.goto('/products');
    await (await openSearch(zh)).click();
    await zh.getByRole('option', { name: '本周推荐' }).waitFor();
    assert.deepEqual(
      await zh.getByRole('listbox').getByRole('option').allTextContents(),
      ['本周推荐'],
    );
    assert.equal(await put(revision + 1, config), 400);
    assert.equal(await put(revision + 1, { zh: '', en: '', items: [] }), 200);
    for (const [i, p] of pages.entries()) {
      await p.goto('/products');
      const field = await openSearch(p);
      await field.click();
      assert.equal(
        await field.getAttribute('placeholder'),
        require('../../public/locales/' + (i ? 'zh-CN' : 'en-US') + '/navigation.json').searchPlaceholder,
      );
      assert.equal(await p.getByRole('listbox').count(), 0);
      await field.fill('STUDIO-BT');
      await field.press('Enter');
      await p.waitForURL(/search=STUDIO-BT/);
      await p
        .locator('main')
        .getByRole('heading', {
          name: i ? '没有符合条件的商品' : 'No products found',
        })
        .waitFor();
      await p.close();
    }
    console.log(
      'Search targets: stale save, invalid ID, disabled, missing translation, withdrawn, reset OK',
    );
  });
};
