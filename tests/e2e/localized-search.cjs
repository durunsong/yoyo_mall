const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const adminSession = require('./admin-session.cjs');
const { run } = require('./translation-worker.cjs');
module.exports = async (db, base) => {
  const ja = 'ja-JP',
    zh = 'zh-CN',
    en = 'en-US';
  const content = Object.fromEntries(
    fs
      .readdirSync('public/locales/en-US')
      .filter(f => f.endsWith('.json') && f !== 'admin.json')
      .map(f => [
        f.slice(0, -5),
        JSON.parse(fs.readFileSync('public/locales/en-US/' + f, 'utf8')),
      ]),
  );
  const pack = await db.languagePack.create({ data: { locale: ja, content } });
  await db.languagePackHead.upsert({
    where: { locale: ja },
    create: { locale: ja, packId: pack.id },
    update: { packId: pack.id },
  });
  const languageDirectory = [
    { code: zh, state: 'published' },
    { code: en, displayName: 'English', state: 'published' },
    {
      code: ja,
      displayName: '日本語',
      state: 'published',
      source: zh,
      autoTranslate: true,
    },
  ];
  await db.systemSettings.update({
    where: { id: 'global' },
    data: { defaultLanguage: zh, languageDirectory },
  });
  const category = await db.category.create({
    data: { name: '手机配件', slug: 'accessories-jp' },
  });
  const create = sku =>
    db.product.create({
      data: {
        sku,
        name: '手机壳',
        slug: sku,
        status: 'PUBLISHED',
        price: 18,
        currency: 'USD',
        categoryId: category.id,
        inventory: { create: { quantity: 4 } },
      },
    });
  const phone = await create('case-jp'),
    bad = await create('banned-jp');
  for (const countryCode of ['FI', 'IS'])
    await db.marketConfig.create({
      data: {
        countryCode,
        countryName: countryCode,
        currency: 'USD',
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 60,
        restrictedProducts: [bad.id],
        shippingZones: {
          create: { name: 'Case', code: 'cases-' + countryCode, baseFee: 0 },
        },
      },
    });
  for (const p of [phone, bad])
    for (const [locale, field, text, published] of [
      [ja, 'name', '携帯ケース', true],
      [ja, 'aliases', '保護具', true],
      [en, 'name', 'Pocket Cover', true],
      [ja, 'description', '未審査', false],
    ])
      await db.catalogTranslation.create({
        data: {
          resource: 'product:' + p.id,
          locale,
          field,
          text,
          published,
          sourceVersion: 'legacy',
        },
      });
  const cfg = {
    zh: '查找配件',
    en: 'Find cases',
    suggestions: true,
    items: [
      ['product', phone.id, '保护壳', 'Case', '防摔'],
      ['category', category.id, '配件', 'Accessories', '周边'],
      ['keyword', phone.sku, '今日精选', 'Pick', ''],
      ['product', phone.id, '当地推荐', '', 'FI', true],
    ].map(([kind, target, zh, en, alias, recommend], order) => ({
      kind,
      target,
      zh,
      en,
      order,
      zhAliases: recommend ? '' : alias,
      enAliases: '',
      enabled: true,
      ...(recommend ? { country: alias, recommend } : {}),
    })),
  };
  await db.searchPromptConfig.upsert({
    where: { id: 'global' },
    create: { id: 'global', config: cfg, revision: 1 },
    update: { config: cfg, revision: { increment: 1 } },
  });
  const words = {
    找手机配件: 'ケースを探す',
    保护壳: 'カバー',
    防摔: '耐衝撃',
    配件: 'アクセサリー',
    周边: '周辺',
    今日精选: '本日の商品',
    当地推荐: '国内限定',
  };
  const calls = [];
  const server = require('node:http').createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const { text, locale } = JSON.parse(raw);
    calls.push([text, locale]);
    res.end(JSON.stringify({ text: words[text] }));
  });
  await new Promise((resolve, reject) =>
    server.on('error', reject).listen(35084, '127.0.0.1', resolve),
  );
  try {
    await adminSession(db, base, async ({ a, ctx, localOnly }) => {
      const api = ctx.request,
        root = '/api/admin/translations',
        url = root + '?kind=search&scope=preparation&id=global&locale=' + ja,
        admin = '/api/admin/search-prompts',
        review = root + '/review';
      const get = async (path, client = api) => {
        const r = await client.get(path);
        assert.equal(r.status(), 200, await r.text());
        return r.json();
      };
      const post = async (path, data, client = api) => {
        const r = await client.post(path, { data });
        assert.equal(r.status(), 200, await r.text());
        return r.json();
      };
      const history = root + '/backfill?kind=search&locale=' + ja;
      await post(history, { action: 'estimate', revision: 0 });
      const stats = await post(history, { action: 'step' });
      assert.equal(stats.totals.total, 7);
      await a.goto('/admin/settings');
      const panel = a.locator('#search-prompts');
      await panel.getByLabel('中文搜索提示').fill('找手机配件');
      const press = name =>
        panel.getByRole('button', { name, exact: true }).press('Enter');
      await press('保存搜索配置');
      await panel.getByText('搜索配置已保存').waitFor();
      const task = await db.translationTask.findFirstOrThrow({
        where: { resource: 'search:global', locale: ja },
        orderBy: { updatedAt: 'desc' },
      });
      await run(task.batch, 'loop');
      assert.equal(calls.length, 7, JSON.stringify(calls));
      const rows = async () => (await get(url)).rows;
      const label = (await rows()).find(r => r.original === '保护壳');
      assert.equal(label.candidate, 'カバー');
      await panel.getByLabel('搜索译文语言').selectOption(ja);
      const field = '保护壳 · 全球 · 名称';
      await panel.getByLabel('候选 · ja-JP · ' + field).fill('特選カバー');
      await press('保存并锁定 · ' + field);
      await panel.getByText(/候选已保存并保护/).waitFor();
      for (const width of [320, 1024, 1920]) {
        await a.setViewportSize({ width, height: 870 });
        // AdminLayout animates the sidebar padding across the lg breakpoint.
        await a.locator('main').evaluate(async main => {
          const frame = main.parentElement;
          frame.getBoundingClientRect();
          await Promise.all(
            frame.getAnimations().map(animation => animation.finished),
          );
        });
        assert(
          await panel.evaluate(e => e.scrollWidth <= e.clientWidth + 1),
          'layout ' + width,
        );
      }
      const guest = async () => {
        const g = await ctx.browser().newContext({ baseURL: base });
        await g.route('**/*', localOnly);
        g.setDefaultTimeout(10000);
        await g.addCookies([
          { name: 'shopping', value: 'FI.USD', url: base },
          { name: 'locale', value: ja, url: base },
        ]);
        return g;
      };
      const g = await guest(),
        p = await g.newPage();
      const go = async () =>
        Promise.all([
          p.waitForResponse(r => r.url() === base + '/api/auth/session'),
          p.goto('/ja-JP', { waitUntil: 'domcontentloaded' }),
        ]);
      const input = p.locator('form[role=search]:visible input');
      await go();
      assert.notEqual(
        await input.getAttribute('placeholder'),
        words['找手机配件'],
      );
      const suggestions = async (q, client = g.request) =>
        (
          await get(
            '/api/search/suggestions?locale=ja-JP&' +
              (q ? 'q=' + encodeURIComponent(q) : 'mode=recommend'),
            client,
          )
        ).items;
      assert.deepEqual(await suggestions('耐衝撃'), []);
      await panel.locator('summary').filter({ hasText: '预览与审核' }).click();
      const act = async name => {
        const checks = panel.locator(
          '[data-review] input[type=checkbox]:enabled',
        );
        await checks.first().waitFor();
        assert.equal(await checks.count(), 7);
        for (const check of await checks.all()) await check.press('Space');
        const [r] = await Promise.all([
          a.waitForResponse(r => r.url() === base + review),
          press(name),
        ]);
        const body = await r.json();
        assert(
          body.results.every(r => !r.error),
          JSON.stringify(body),
        );
      };
      await act('通过所选');
      await panel
        .getByText(/候选 · approved/)
        .first()
        .waitFor();
      await act('发布所选');
      const labels = ['特選カバー', 'アクセサリー', '本日の商品'];
      const hot = async () => {
        await go();
        assert.equal(await input.getAttribute('placeholder'), 'ケースを探す');
        await input.click();
        const opts = p.getByRole('listbox').getByRole('option');
        await opts.first().waitFor();
        return opts.allTextContents();
      };
      assert.deepEqual(await hot(), labels);
      await input.press('Escape');
      for (const [name, code, hint] of [
        ['English', en, cfg.en],
        ['日本語', ja, words['找手机配件']],
      ]) {
        await p
          .getByRole('button', { name: /^(Change language|切换语言)$/ })
          .first()
          .press('Enter');
        await p.getByRole('menuitem', { name }).press('Enter');
        await p.waitForURL(base + '/' + code);
        await p
          .locator('form[role=search]:visible')
          .getByPlaceholder(hint, { exact: true })
          .waitFor();
      }
      for (const [i, path] of [
        '/products/' + phone.slug,
        '/products?category=' + category.id,
        '/products?search=' + phone.sku,
      ].entries()) {
        assert.deepEqual(await hot(), labels);
        for (let j = 0; j <= i; j++) await input.press('ArrowDown');
        await input.press('Enter');
        await p.waitForURL(base + '/' + ja + path);
        await p
          .locator('main')
          .getByText('携帯ケース', { exact: true })
          .first()
          .waitFor();
      }
      const search = async (term, client = g.request) => {
        const r = await get(
          '/api/products?sortBy=relevance&search=' + encodeURIComponent(term),
          client,
        );
        assert.equal(r.pagination.total, r.data.length);
        return r.data.map(p => p.id);
      };
      for (const q of [
        '携帯ケース',
        '保護具',
        '耐衝撃',
        'Pocket Cover',
        phone.sku,
      ])
        assert.deepEqual(await search(q), [phone.id], q);
      assert.deepEqual(await search('未審査'), []);
      for (const q of ['携帯', '耐衝', '保護'])
        assert.deepEqual(
          (await suggestions(q)).map(i => i.href),
          ['/products/' + phone.id],
        );
      assert.deepEqual(
        (await suggestions()).map(i => i.label),
        ['国内限定'],
      );
      const event = async data => {
        const r = await g.request.post('/api/shopping-events', { data });
        assert.equal(r.status(), 204, await r.text());
      };
      const action = randomUUID();
      await event({ consent: true, search: true });
      await event({
        kind: 'search',
        locale: ja,
        action,
        term: '耐衝撃',
        filters: { limit: 10 },
        shown: [phone.id],
        hits: 1,
      });
      await event({
        kind: 'result-click',
        action: randomUUID(),
        search: action,
        productId: phone.id,
      });
      assert.equal(
        await db.searchSubmission.count({
          where: { locale: ja, term: '耐衝撃', shown: { has: phone.id } },
        }),
        1,
      );
      assert.equal(
        await db.searchClick.count({ where: { productId: phone.id } }),
        1,
      );
      await g.addCookies([{ name: 'shopping', value: 'IS.USD', url: base }]);
      assert.deepEqual(await suggestions(), []);
      const write = async (modify, expected = 200) => {
        const { revision, config } = await get(admin);
        modify(config);
        const res = await api.put(admin, { data: { revision, config } });
        assert.equal(res.status(), expected, await res.text());
        return res.json();
      };
      const conflict = await write(c => {
        c.items[1].enAliases = '耐衝撃';
      }, 409);
      assert.match(conflict.error, /别名/);
      const reordered = await write(c => {
        c.items.reverse();
        for (const i of c.items) {
          delete i.id;
          i.order = 10 - i.order;
        }
      });
      assert.equal(
        'prompt:' + reordered.config.items.at(-1).id,
        label.resource,
      );
      assert.deepEqual(await hot(), [...labels].reverse());
      const prior = await db.translationDecision.findFirstOrThrow({
        where: { key: label.key, action: 'publish' },
      });
      const select = async () => {
        const { key, revision } = (await rows()).find(r => r.key === label.key);
        return { key, revision };
      };
      await post(url, {
        ...(await select()),
        action: 'draft',
        text: '新カバー',
      });
      for (const action of ['approve', 'publish', 'restore']) {
        const result = await post(review, {
          locale: ja,
          action,
          fields: [
            {
              ...(await select()),
              ...(action === 'restore' ? { version: prior.id } : {}),
            },
          ],
        });
        assert(!result.results[0].error, JSON.stringify(result));
        if (action === 'publish') assert((await hot()).includes('新カバー'));
      }
      const fresh = await guest();
      const restored = await fresh.newPage();
      await restored.goto('/ja-JP');
      await restored.locator('form[role=search]:visible input').click();
      await restored.getByRole('option', { name: labels[0] }).waitFor();
      assert.equal(
        (await suggestions('耐衝', fresh.request))[0].label,
        labels[0],
      );
      await fresh.close();
      await write(c => {
        c.items.find(i => i.target === phone.id && !i.recommend).enabled =
          false;
      });
      assert.deepEqual(await suggestions('耐衝'), []);
      assert.deepEqual(await search('耐衝撃'), []);
      await db.product.update({
        where: { id: phone.id },
        data: { status: 'ARCHIVED' },
      });
      assert.deepEqual(await suggestions('携帯'), []);
      assert.deepEqual(await search('携帯ケース'), []);
      assert.equal(calls.length, 7);
      await g.close();
      console.log(
        'E1: historical scan, 7 isolated calls, inline edit and review, three destinations, ranking, sales restrictions, market recommendations, stats, reorder, alias conflict and restore OK',
      );
    });
  } finally {
    server.close();
  }
};
