const assert = require('node:assert/strict');
const fs = require('node:fs');
module.exports = async (db, a, page, ids) => {
  const api = a.request,
    base = new URL(a.url()).origin,
    ja = 'ja-JP',
    en = 'en-US',
    zh = 'zh-CN';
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
    { code: en, state: 'published' },
    { code: ja, source: zh, state: 'published', displayName: '日本語' },
  ];
  const settings = { defaultLanguage: zh, languageDirectory };
  await db.systemSettings.upsert({
    where: { id: 'global' },
    create: { id: 'global', ...settings },
    update: settings,
  });
  const root = '/api/admin/translations',
    review = root + '/review',
    endpoint = '/api/admin/home-config/releases',
    preview = '/api/admin/home-config/preview';
  const post = async (url, data, status = 200) => {
    const r = await api.post(url, { data });
    assert.equal(r.status(), status, await r.text());
    return r.json();
  };
  const get = async (url, client = api) => {
    const r = await client.get(url);
    assert.equal(r.status(), 200, await r.text());
    return r.json();
  };
  const now = Date.now(),
    time = offset => new Date(now + offset).toISOString(),
    window = { startsAt: time(-60000), endsAt: time(3600000) };
  await db.homeRelease.updateMany({
    where: { publishedAt: { not: null }, withdrawnAt: null },
    data: { withdrawnAt: new Date(), withdrawnBy: 'fixture' },
  });
  await db.homeBanner.updateMany({ data: { isActive: false } });
  const banner = await db.homeBanner.create({
    data: {
      imageUrl: '/icons/web-icon.svg',
      altText: '春日横幅',
      linkUrl: '/products',
    },
  });
  const modules = [
    {
      id: 'spring',
      enabled: true,
      type: 'brand-showcase',
      order: 1,
      config: {
        confirmed: true,
        title: '春装',
        buttonText: '去选购',
        linkUrl: '/products',
      },
      translations: { [en]: { title: 'Spring' } },
    },
    {
      id: 'summer',
      enabled: true,
      type: 'brand-showcase',
      order: 2,
      config: { confirmed: true, title: '夏装', linkUrl: '/products' },
    },
  ];
  const active = await db.homeConfig.create({ data: { modules } });
  const save = (scope, items = modules) =>
    post(endpoint, { action: 'save', scope, modules: items, ...window });
  const publish = r =>
    post(endpoint, { action: 'publish', id: r.id, revision: r.revision });
  const markets = ['FI', 'IS'];
  for (const countryCode of markets)
    await db.marketConfig.create({
      data: {
        countryCode,
        countryName: countryCode,
        currency: 'USD',
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 60,
        shippingZones: {
          create: { name: 'Merch', code: 'merch-' + countryCode, baseFee: 0 },
        },
      },
    });
  const fi = await save('FI');
  await publish(fi);
  await db.homeBanner.update({
    where: { id: banner.id },
    data: { imageUrl: '/icons/web-logo.svg' },
  });
  const second = await save('IS');
  await publish(second);
  const draft = await save('FI', [
    { ...modules[0], config: { ...modules[0].config, title: '未发布设计' } },
  ]);
  const announcement = (
    await post(
      '/api/announcements',
      { title: '本周限定', content: '限时开放', isActive: true, ...window },
      201,
    )
  ).data;
  await post(
    '/api/announcements',
    { title: '无效', startsAt: time(60), endsAt: time(10) },
    400,
  );
  await db.campaignCopy.upsert({
    where: { resource: 'detail' },
    create: {
      resource: 'detail',
      translations: { [zh]: { reviewsTitle: '商品心得' } },
    },
    update: { translations: { [zh]: { reviewsTitle: '商品心得' } } },
  });
  const query = (id = 'global') =>
    root + '?kind=merch&scope=preparation&id=' + id + '&locale=' + ja;
  const rows = async id => (await get(query(id))).rows;
  const history = root + '/backfill?kind=merch&locale=' + ja;
  await post(history, { action: 'estimate', revision: 0 });
  const stats = await post(history, { action: 'step' });
  assert(stats.totals.total >= 12, JSON.stringify(stats));
  const groups = await rows();
  assert(groups.some(r => r.resource === 'settings:global'));
  await db.homeBanner.update({
    where: { id: banner.id },
    data: { altText: null },
  });
  const imageOnly = await rows();
  assert(!imageOnly.some(r => r.resource === 'banner:' + banner.id));
  await db.homeBanner.update({
    where: { id: banner.id },
    data: { altText: '春日横幅' },
  });
  assert.equal((await rows(draft.id)).length, 0);
  const key = 'release:' + fi.id + ':spring',
    hero = 'hero:' + fi.id + ':' + banner.id;
  const texts = [
    [key, 'title', '春の服'],
    [key, 'buttonText', '今すぐ見る'],
    [hero, 'altText', '春の案内'],
    ['announcement:' + announcement.id, 'title', '今週限定'],
    ['detail', 'reviewsTitle', 'お客様の声'],
  ];
  const find = async (resource, field) => {
    const row = (
      await rows(/^(release|hero):/.test(resource) ? fi.id : 'global')
    ).find(r => r.resource === resource && r.field === field);
    assert(row, resource + ' ' + field);
    return { key: row.key, revision: row.revision };
  };
  const input = async ([resource, field, text]) =>
    post(query(/^(release|hero):/.test(resource) ? fi.id : 'global'), {
      ...(await find(resource, field)),
      action: 'draft',
      text,
    });
  const act = async (action, list, version) => {
    const result = await post(review, {
      locale: ja,
      action,
      fields: await Promise.all(
        list.map(async ([r, f]) => ({ ...(await find(r, f)), version })),
      ),
    });
    assert(
      result.results.every(r => !r.error),
      JSON.stringify(result),
    );
  };
  for (const t of texts) if (t[1] !== 'buttonText') await input(t);
  const open = async (scope, group) => {
    const panel = scope.locator(`[data-merch="${group}"]`);
    await panel.locator('summary').first().press('Enter');
    await panel.getByLabel(group + '译文语言').selectOption(ja);
    await panel.getByRole('textbox').first().waitFor();
    return panel;
  };
  await a.goto('/admin/home-config');
  const regular = await open(a, '首页');
  const original = await find('module:spring', 'title');
  const reordered = [
    { ...modules[1], order: 1 },
    { ...modules[0], order: 2 },
  ];
  await db.homeConfig.update({
    where: { id: active.id },
    data: { modules: reordered },
  });
  assert.deepEqual(await find('module:spring', 'title'), original);
  await db.homeConfig.update({
    where: { id: active.id },
    data: {
      modules: [
        reordered[0],
        { ...reordered[1], config: { ...modules[0].config, title: '新版本' } },
      ],
    },
  });
  await post(query(), { ...original, action: 'draft', text: '旧版' }, 409);
  await regular.locator('summary').first().press('Enter');
  await a.getByRole('button', { name: '管理定时版本' }).press('Enter');
  const tile = a.locator(`[data-release="${fi.id}"]`);
  const panel = await open(tile, '快照');
  const label = (await rows(fi.id)).find(
    r => r.resource === key && r.field === 'buttonText',
  ).context;
  await panel.getByLabel('候选 · ja-JP · ' + label).fill(texts[1][2]);
  await panel
    .getByRole('button', { name: '保存并锁定 · ' + label })
    .press('Enter');
  await panel.getByText(/候选已保存并保护/).waitFor();
  for (const width of [320, 1024, 1920]) {
    await a.setViewportSize({ width, height: 910 });
    assert(
      await panel.evaluate(e => e.scrollWidth <= e.clientWidth + 1),
      'layout ' + width,
    );
  }
  const at = { id: fi.id, revision: fi.revision, country: 'FI', locale: ja };
  await post(preview, { ...at, at: window.endsAt }, 400);
  await post(preview, { ...at, at: time(0), country: 'IS' }, 400);
  await a.getByLabel('预览市场').selectOption('FI');
  await a.getByLabel('预览语言').selectOption(ja);
  await a.getByLabel(/预览时间 UTC/).fill(time(0).slice(0, 16));
  const [res] = await Promise.all([
    a.waitForResponse(r => r.url() === base + preview),
    tile.getByRole('button', { name: '预览快照' }).press('Enter'),
  ]);
  assert.equal(res.status(), 200, await res.text());
  assert.match(res.headers()['cache-control'], /no-store/);
  await a
    .frameLocator('iframe[title="定时版本预览"]')
    .getByText('今すぐ見る', { exact: true })
    .first()
    .waitFor();
  await a.keyboard.press('Escape');
  const visit = async (country, lang = ja, client = page) => {
    await client.context().addCookies([
      { url: base, name: 'shopping', value: country + '.USD' },
      { url: base, name: 'locale', value: lang },
    ]);
    await client.goto('/' + lang);
    await client.locator('[data-home-module=brand-showcase]').first().waitFor();
    return client.locator('main').innerText();
  };
  assert.doesNotMatch(await visit('FI'), /今すぐ見る|春の服|未发布设计/);
  await a.goto('/admin/home-config/banners');
  await open(a, '轮播');
  await a.goto('/admin/settings');
  await open(a, '站点');
  await a.getByRole('tab', { name: '公告管理' }).press('Enter');
  const news = await open(a, '公告');
  assert(
    (
      await news
        .locator('textarea')
        .evaluateAll(nodes => nodes.map(node => node.value))
    ).includes('今週限定'),
  );
  await act('approve', texts);
  await act('publish', texts);
  const live = await visit('FI');
  assert.match(live, /春の服/);
  assert.match(live, /今すぐ見る/);
  assert(!live.includes('未发布设计'));
  const banners = async () =>
    (await get('/api/home-banners', page.request)).data[0];
  assert.equal((await banners()).imageUrl, '/icons/web-icon.svg');
  assert.equal((await banners()).altText, '春の案内');
  assert.equal((await banners()).linkUrl, '/products');
  const feed = async () =>
    (await get('/api/announcements?locale=' + ja, page.request)).data.find(
      r => r.id === announcement.id,
    );
  assert.equal((await feed()).title, '今週限定');
  assert.doesNotMatch(await visit('IS'), /今すぐ見る|春の服|未发布设计/);
  assert.equal((await banners()).imageUrl, '/icons/web-logo.svg');
  assert.match(await visit('FI', en), /Spring/);
  await visit('FI');
  await page.goto('/ja-JP/products/' + ids[0]);
  await page.getByRole('tab', { name: /お客様の声/ }).waitFor();
  const prior = await db.translationDecision.findFirstOrThrow({
    where: {
      resource: key,
      field: 'buttonText',
      locale: ja,
      action: 'publish',
    },
  });
  const changed = [[key, 'buttonText', '詳しく見る']];
  await input(changed[0]);
  await act('approve', changed);
  await act('publish', changed);
  assert.match(await visit('FI'), /詳しく見る/);
  await act('restore', changed, prior.id);
  const fresh = await page.context().browser().newContext({ baseURL: base });
  await fresh.route('**/*', r =>
    r
      .request()
      .url()
      .startsWith(base + '/')
      ? r.continue()
      : r.abort(),
  );
  assert.match(await visit('FI', ja, await fresh.newPage()), /今すぐ見る/);
  await fresh.close();
  const shift = await api.patch('/api/announcements/' + announcement.id, {
    data: { startsAt: time(200000), endsAt: time(600000) },
  });
  assert.equal(shift.status(), 200, await shift.text());
  assert.equal(await feed(), undefined);
  assert.equal(
    (await db.homeRelease.findUnique({ where: { id: draft.id } })).publishedAt,
    null,
  );
  assert.deepEqual(
    (await db.homeRelease.findUnique({ where: { id: fi.id } })).modules,
    fi.modules,
  );
  await post(
    endpoint,
    {
      action: 'save',
      scope: 'FI',
      ...window,
      modules: [
        {
          ...modules[0],
          config: { ...modules[0].config, linkUrl: 'javascript:bad' },
        },
      ],
    },
    400,
  );
  console.log(
    'E2: inline Japanese, scan, time preview, stable module ID, stale write, two markets, banners, scheduled announcement, product reviews and restore OK',
  );
};
