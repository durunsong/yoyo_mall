const assert = require('node:assert/strict');
module.exports = async (db, a, page, ids) => {
  const endpoint = '/api/admin/home-config';
  const active = await db.homeConfig.findFirstOrThrow({
    where: { isActive: true },
  });
  const category = (
    await db.product.findUniqueOrThrow({ where: { id: ids[1] } })
  ).categoryId;
  const path = id => '/products/' + id;
  const categoryPath = '/products?category=' + category;
  const row = (id, type, order, config) => ({
    id,
    type,
    order,
    config,
    enabled: true,
  });
  const manual = [ids[1], ids[0], ids[1]];
  const modules = [
    row('banner', 'banner', 1, {}),
    row('cat', 'category-nav', 2, {}),
    row('shelf', 'product-section', 3, {
      type: 'manual',
      productIds: manual,
      title: 'Manual',
    }),
    row('legacy', 'content-cards', 4, [
      { title: 'Sample card', link: '/products' },
    ]),
    row('future', 'not-yet-supported', 5, { title: 'Unknown' }),
  ];
  await db.homeConfig.update({ where: { id: active.id }, data: { modules } });
  assert.equal(
    (
      await page.request.post(endpoint + '/preview', { data: { modules } })
    ).status(),
    401,
  );
  const getPublic = async () =>
    (await (await page.request.get('/api/home-config')).json()).data.modules;
  const order = scope =>
    scope
      .locator('[data-home-module]')
      .evaluateAll(nodes => nodes.map(n => n.dataset.homeModule));
  const expected = [
    'banner',
    'promo-banner',
    'category-nav',
    'brand-showcase',
    'product-section',
    'content-cards',
  ];
  const before = await getPublic();
  assert.deepEqual(
    before.map(b => b.type),
    ['banner', 'category-nav', 'product-section'],
  );
  const button = (scope, name) =>
    scope.getByRole('button', { name, exact: true });
  const dialog = a.getByRole('dialog');
  const save = async () => {
    const response = a.waitForResponse(
      r => r.url().endsWith(endpoint) && r.request().method() === 'PUT',
    );
    await button(a, '保存配置').click();
    const r = await response;
    assert.equal(r.status(), 200);
    return (await r.json()).data.modules;
  };
  await a.setViewportSize({ width: 1440, height: 1080 });
  await a.goto('/admin/home-config');
  const features = [
    ['促销横幅', '限时活动', 'Limited offer', path(ids[2])],
    ['品牌展示', '设计工作室', 'Design Studio', categoryPath],
    ['内容卡片', '新品指南', 'New arrivals', path(ids[3])],
  ];
  for (const [name, zh, en, href] of features) {
    await button(a, name).press('Enter');
    await dialog.getByLabel('展示标题（原文）').fill(en);
    await dialog.getByLabel('跳转链接').fill(href);
    await dialog.getByLabel('中文标题').fill(zh);
    await dialog.getByRole('tab', { name: 'English', exact: true }).click();
    await dialog.getByLabel('英文标题').fill(en);
    if (name === '促销横幅') {
      await dialog.getByLabel('英文图片地址').fill('/missing-promo-image.png');
      await button(dialog, '保存配置').click();
      await a
        .getByText('请填写标题、有效的商品或分类地址，并确认前台展示')
        .first()
        .waitFor();
    }
    await dialog.getByLabel('确认前台展示').check();
    await button(dialog, '保存配置').press('Enter');
    await dialog.waitFor({ state: 'hidden' });
  }
  async function drag(source, target, id) {
    const from = button(a, '移动' + source);
    await from.hover();
    const to = await button(a, '移动' + target).boundingBox();
    await a.mouse.down();
    await a.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
      steps: 16,
    });
    await a
      .locator('[aria-live="assertive"]')
      .filter({ hasText: `droppable area ${id}` })
      .waitFor({ state: 'attached' });
    await a.mouse.up();
    await from.evaluate(async node => {
      await new Promise(requestAnimationFrame);
      await Promise.allSettled(
        node
          .closest('main')
          .getAnimations({ subtree: true })
          .filter(a => a.effect?.getTiming().iterations === 1)
          .map(a => a.finished),
      );
    });
  }
  await drag('促销横幅', '分类导航', 'cat');
  await drag('品牌展示', '商品模块', 'shelf');
  await a.getByText('模块顺序已调整').first().waitFor();
  // dnd-kit suppresses the click immediately following a pointer drop.
  await a.getByText('模块顺序已调整').first().waitFor({ state: 'hidden' });
  const preview = a.waitForResponse(r =>
    r.url().endsWith(endpoint + '/preview'),
  );
  await button(a, '预览首页').click();
  assert.equal((await preview).status(), 200);
  await dialog.getByText('首页预览', { exact: true }).waitFor();
  assert.deepEqual(await order(dialog), expected);
  assert.deepEqual(await getPublic(), before);
  await a.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  const saved = await save();
  assert.deepEqual(
    saved.find(m => m.id === 'legacy').config,
    modules[3].config,
  );
  for (const [locale, width] of [
    ['zh-CN', 1280],
    ['en-US', 390],
    ['zh-CN', 390],
    ['en-US', 1280],
  ]) {
    await page.setViewportSize({ width, height: 844 });
    const main = page.locator('main');
    await page.goto('/' + locale);
    await main.locator('[data-home-module=content-cards]').waitFor();
    assert.deepEqual(await order(main), expected);
    assert.equal(await main.getByText('Sample card').count(), 0);
    for (const [, zh, en] of features)
      await main
        .getByRole('heading', {
          name: locale === 'zh-CN' ? zh : en,
          exact: true,
        })
        .waitFor();
    const filter = type => main.locator(`[data-home-module="${type}"]`);
    const shelfLinks = await filter('product-section')
      .locator('a[href*="/products/"]')
      .evaluateAll(links => links.map(l => l.getAttribute('href')));
    assert.deepEqual([...new Set(shelfLinks)], [`/${locale}/products/home-test-1`, `/${locale}/products/home-test-0`]);
    if (locale === 'en-US')
      await filter('promo-banner')
        .locator('img')
        .waitFor({ state: 'detached' });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    for (const [i, type] of expected.entries()) {
      const link = filter(type)
        .locator(i === 4 ? 'a[href*="/products/"]' : 'a')
        .first();
      const href = await link.getAttribute('href');
      if (i % 2 === 1) assert.equal(href, `/${locale}/`+['products/home-test-2','categories/home-test-category-1','products/home-test-3'][(i-1)/2]);
      assert.match(href, /^\/(?:(?:en-US|zh-CN)\/)?(?:products|categories)(\/|\?category=)/);
      await link.press('Enter');
      await page.waitForURL(new URL(href, page.url()).href);
      await page.locator('main h1:visible').first().waitFor();
      await page.goto('/' + locale);
      await filter('content-cards').waitFor();
    }
  }
  const toggle = a.getByRole('switch', { name: '启用商品模块' });
  await toggle.click();
  await save();
  await page.goto('/en-US');
  await page.locator('main [data-home-module=brand-showcase]').waitFor();
  assert.deepEqual(
    await order(page.locator('main')),
    expected.filter(t => t !== 'product-section'),
  );
  await toggle.click();
  assert.deepEqual(
    (await save()).find(m => m.id === 'shelf').config.productIds,
    manual,
  );
  await db.marketConfig.create({
    data: {
      countryCode: 'US',
      countryName: 'Test',
      currency: 'USD',
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 60,
      restrictedProducts: [ids[2]],
      shippingZones: { create: { name: 'Local', code: 'home', baseFee: 0 } },
    },
  });
  await page
    .context()
    .addCookies([
      { name: 'shopping', value: 'US.USD', url: new URL(page.url()).origin },
    ]);
  await db.product.delete({ where: { id: ids[3] } });
  const current = await db.homeConfig.findUniqueOrThrow({
    where: { id: active.id },
  });
  await db.homeConfig.update({
    where: { id: active.id },
    data: {
      modules: [
        ...current.modules,
        row('invalid', 'brand-showcase', 2, {
          title: 'Unsafe',
          linkUrl: '/admin',
          confirmed: true,
        }),
      ],
    },
  });
  await page.goto('/en-US');
  await page.locator('main [data-home-module=brand-showcase]').waitFor();
  const remaining = [
    'banner',
    'category-nav',
    'brand-showcase',
    'product-section',
  ];
  assert.deepEqual(await order(page.locator('main')), remaining);
  assert.deepEqual(
    (await getPublic()).map(b => b.type),
    remaining,
  );
  console.log(
    'Home modules: admin preview, drag, six destinations, bilingual mobile, disable/restore, old samples, bad image/link, blocked and deleted targets OK',
  );
};
