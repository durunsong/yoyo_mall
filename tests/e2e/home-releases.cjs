const assert = require('node:assert/strict');
module.exports = async (db, a, page, ids) => {
  const endpoint = '/api/admin/home-config/releases';
  const preview = '/api/admin/home-config/preview';
  const origin = new URL(a.url()).origin;
  const button = (scope, name) =>
    scope.getByRole('button', { name, exact: true });
  const row = id => a.locator(`[data-release="${id}"]`);
  const scope = async country =>
    page
      .context()
      .addCookies([{ name: 'shopping', value: country + '.USD', url: origin }]);
  await db.marketConfig.create({
    data: {
      countryCode: 'GB',
      countryName: 'Britain',
      currency: 'USD',
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 60,
      shippingZones: { create: { name: 'Local', code: 'gb-home', baseFee: 0 } },
    },
  });
  await db.homeBanner.updateMany({ data: { isActive: false } });
  const hero = await db.homeBanner.create({
    data: { imageUrl: '/icons/web-logo.svg', altText: 'Original hero' },
  });
  const baseline = [
    {
      id: 'catalog',
      type: 'brand-showcase',
      enabled: true,
      order: 1,
      config: { confirmed: true, title: 'Store edition', linkUrl: '/products' },
    },
  ];
  await db.homeConfig.updateMany({
    where: { isActive: true },
    data: { modules: baseline },
  });
  const post = async (data, code) => {
    const r = await a.request.post(endpoint, { data });
    assert.equal(r.status(), code, await r.text());
    return r.json();
  };
  const dates = (start, end) => ({
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(end).toISOString(),
  });
  const common = {
    scope: 'store',
    action: 'save',
    ...dates(Date.now() - 1000, Date.now() + 180000),
    modules: baseline,
  };
  const store = await post(common, 200);
  const publish = r => ({ action: 'publish', id: r.id, revision: r.revision });
  await post(publish(store), 200);
  const broken = await post(
    {
      ...common,
      scope: 'GB',
      modules: [
        {
          ...baseline[0],
          config: { ...baseline[0].config, imageUrl: '/icons/not-present.png' },
        },
      ],
    },
    200,
  );
  await post(publish(broken), 422);
  const log = async objectId =>
    (
      await (
        await a.request.get('/api/admin/audit', { params: { objectId } })
      ).json()
    ).events;
  assert(
    (await log(store.id)).some(
      e =>
        e.action === 'home-release.publish' &&
        e.result === 'SUCCEEDED' &&
        e.version === String(store.revision),
    ),
  );
  assert(
    (await log(broken.id)).some(
      e => e.result === 'FAILED' && e.reason === 'INVALID_INPUT',
    ),
  );
  await a.goto('/admin/home-config');
  await button(a, '管理定时版本').press('Enter');
  await row(store.id).waitFor();
  await a.getByLabel('目标市场').selectOption('GB');
  await button(a, '促销横幅').click();
  const dialog = a.getByRole('dialog');
  await dialog.getByLabel('展示标题（原文）').fill('London season');
  await dialog.getByLabel('跳转链接').fill('/products/' + ids[2]);
  await dialog.getByLabel('中文标题').fill('伦敦季');
  await dialog.getByLabel('确认前台展示').check();
  await button(dialog, '保存配置').click();
  await dialog.waitFor({ state: 'hidden' });
  async function period(start, end) {
    const times = dates(start, end);
    // datetime-local normalizes zero seconds away; use the native canonical value.
    const local = iso => iso.slice(0, 19).replace(/:00$/, '');
    await a.getByLabel('开始 UTC').fill(local(times.startsAt));
    await a.getByLabel('结束 UTC').fill(local(times.endsAt));
  }
  async function action(scope, name) {
    const response = a.waitForResponse(
      r => r.url().endsWith(endpoint) && r.request().method() === 'POST',
    );
    await button(scope, name).press('Enter');
    const r = await response;
    assert.equal(r.status(), 200, await r.text());
    return r.json();
  }
  await period(Date.now() - 1000, Date.now() + 150000);
  const draft = await action(a, '保存新草稿');
  assert.equal(draft.scope, 'GB');
  const anon = await page.request.post(preview, {
    data: { id: draft.id },
    headers: { 'User-Agent': 'Googlebot' },
  });
  assert.equal(anon.status(), 401);
  assert(!(await anon.text()).includes('London season'));
  assert.equal((await page.request.get(endpoint)).status(), 401);
  const read = async country => {
    await scope(country);
    const response = await page.request.get('/api/home-config');
    assert.match(response.headers()['cache-control'], /no-store/);
    return (await response.json()).data.modules.map(m => m.config.title);
  };
  const ordinary = ['Store edition'];
  assert.deepEqual(await read('GB'), ordinary);
  for (const [locale, width, country, title] of [
    ['en-US', 390, 'GB', 'London season'],
    ['zh-CN', 1280, 'GB', '伦敦季'],
    ['en-US', 390, 'US', null],
  ]) {
    await a.getByLabel('预览市场').selectOption(country);
    await a.getByLabel('设备宽度').selectOption(String(width));
    await a.getByLabel('预览语言').selectOption(locale);
    const response = a.waitForResponse(r => r.url().endsWith(preview));
    await button(row(draft.id), '预览快照').click();
    const r = await response;
    assert.equal(r.status(), 200);
    assert.match(r.headers()['x-robots-tag'], /noindex/);
    const frame = a.frameLocator('iframe[title="定时版本预览"]');
    await frame.getByText('Store edition', { exact: true }).waitFor();
    assert.equal(
      await frame
        .locator('body')
        .evaluate(b => b.ownerDocument.defaultView.innerWidth),
      width,
    );
    if (title) await frame.getByText(title, { exact: true }).waitFor();
    else
      assert.equal(
        await frame.locator('[data-home-module=promo-banner]').count(),
        0,
      );
    await button(dialog, 'Close').press('Enter');
    await dialog.waitFor({ state: 'hidden' });
  }
  await db.homeBanner.update({
    where: { id: hero.id },
    data: { altText: 'Modified hero' },
  });
  const now = Date.now();
  await period(now + 5000, now + 18000);
  const updated = await action(a, '更新草稿');
  await post(publish(draft), 409);
  const published = await action(row(draft.id), '发布快照');
  assert.equal(
    (await post(publish(updated), 200)).publishedAt,
    published.publishedAt,
  );
  const competing = await post({ ...common, scope: 'GB' }, 200);
  await post(publish(competing), 409);
  assert.deepEqual(await read('GB'), ordinary);
  await db.homeBanner.update({
    where: { id: hero.id },
    data: { altText: 'Later hero' },
  });
  const waitUntil = async time =>
    new Promise(resolve =>
      setTimeout(resolve, Math.max(0, Date.parse(time) - Date.now() + 50)),
    );
  await waitUntil(published.startsAt);
  const check = async (country, locale, width, title) => {
    await scope(country);
    await page.setViewportSize({ width, height: 920 });
    await page.goto('/' + locale);
    await page
      .locator('main')
      .getByText('Store edition', { exact: true })
      .waitFor();
    if (title)
      await page.locator('main').getByText(title, { exact: true }).waitFor();
    else
      assert.equal(
        await page.locator('main [data-home-module=promo-banner]').count(),
        0,
      );
    assert.deepEqual(
      await read(country),
      title ? [...ordinary, title] : ordinary,
    );
    const heroes = (await (await page.request.get('/api/home-banners')).json())
      .data;
    assert.equal(heroes[0].altText, title ? 'Modified hero' : 'Original hero');
  };
  await check('GB', 'en-US', 390, 'London season');
  await check('GB', 'zh-CN', 1280, '伦敦季');
  await check('US', 'zh-CN', 390);
  await waitUntil(published.endsAt);
  await check('GB', 'en-US', 390);
  await check('US', 'en-US', 1280);
  await period(Date.parse(published.endsAt), Date.now() + 120000);
  const restore = await action(row(draft.id), '恢复为新草稿');
  assert.equal(restore.restoredFrom, draft.id);
  assert.notEqual(restore.id, draft.id);
  assert(restore.editedBy);
  assert(!restore.publishedAt);
  assert.deepEqual(await read('GB'), ordinary);
  await action(row(restore.id), '发布快照');
  await check('GB', 'zh-CN', 390, '伦敦季');
  const withdrawn = await action(row(restore.id), '撤回版本');
  assert.equal(withdrawn.withdrawnBy, published.publishedBy);
  await check('GB', 'en-US', 1280);
  await check('US', 'zh-CN', 390);
  assert.deepEqual(
    (await db.homeConfig.findFirstOrThrow({ where: { isActive: true } }))
      .modules,
    baseline,
  );
  console.log(
    'Home releases: GB/US previews, bilingual 390/1280, scheduled start/end, immutable banners, conflicts, replay, recovery, withdrawal and crawler denial OK',
  );
};
