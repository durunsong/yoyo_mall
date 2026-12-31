const assert = require('node:assert/strict');

module.exports = async (db, a, page, ids) => {
  const shelf = (title, id, order) => ({
    type: 'product-section',
    order,
    enabled: true,
    config: {
      type: 'featured',
      title,
      productIds: [id],
      limit: 3,
      extra: 'keep',
    },
  });
  const active = await db.homeConfig.findFirstOrThrow({
    where: { isActive: true },
  });
  await db.homeConfig.update({
    where: { id: active.id },
    data: {
      modules: [
        shelf('精选商品', ids[0], 1),
        shelf('Legacy weekly', ids[1], 2),
      ],
    },
  });
  const banner = await db.homeBanner.findFirstOrThrow();
  await db.homeBanner.update({
    where: { id: banner.id },
    data: { isActive: true },
  });
  await db.announcement.create({
    data: { title: 'Legacy notice', content: 'Original', isActive: true },
  });
  await page.route('**/home-test-*.svg', r =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="220"><text x="40" y="110">${r.request().url().endsWith('zh.svg') ? '本周精选' : 'Weekly Picks'}</text></svg>`,
    }),
  );
  const button = (scope, name) =>
    scope.getByRole('button', { name, exact: true });
  const press = (scope, name) => button(scope, name).press('Enter');
  const dialog = a.getByRole('dialog');
  const endpoint = '/api/admin/campaign-copy';
  const home = '/api/admin/home-config';
  const read = async () => (await (await a.request.get(home)).json()).data;
  assert.equal((await page.request.put(endpoint, { data: {} })).status(), 401);
  assert.equal(
    (
      await page.request.post('/api/announcements', {
        data: { title: 'Rejected' },
      })
    ).status(),
    401,
  );
  await page.goto('/en-US');
  await page.getByRole('region', { name: '精选商品' }).waitFor();
  await page.getByRole('region', { name: 'Legacy weekly' }).waitFor();
  await a.goto('/admin/home-config');
  const save = async (name = '保存配置', status = 200) => {
    const res = a.waitForResponse(
      r => r.url().endsWith(home) && r.request().method() === 'PUT',
    );
    await button(a, name).click();
    assert.equal((await res).status(), status);
  };
  await save('为旧模块补充标识');
  const before = await read();
  const keys = before.modules.map(m => m.id);
  assert.equal(new Set(keys).size, 2);
  const fill = async (lang, values) => {
    await dialog
      .getByRole('tab', {
        name: lang === '英文' ? 'English' : '中文',
        exact: true,
      })
      .press('Enter');
    for (const [name, value] of Object.entries(values))
      await dialog.getByLabel(lang + name, { exact: true }).fill(value);
    const preview = dialog.getByRole('region', { name: lang + '预览' });
    for (const [name, value] of Object.entries(values))
      if (name !== '图片地址' && value)
        await preview.getByText(value, { exact: true }).waitFor();
  };
  const edit = button(a, '编辑商品模块');
  await edit.nth(1).click();
  await fill('中文', {
    标题: '本周精选',
    副标题: '人气单品',
    按钮文字: '查看本周',
  });
  await fill('英文', {
    标题: 'Weekly Picks',
    副标题: 'Popular now',
    按钮文字: 'Browse picks',
  });
  await press(dialog, '保存配置');
  await dialog.waitFor({ state: 'hidden' });
  const drag = button(a, '移动商品模块').nth(1);
  await drag.hover();
  const target = await button(a, '移动商品模块').first().boundingBox();
  await a.mouse.down();
  await a.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    { steps: 14 },
  );
  await a
    .locator('[aria-live="assertive"]')
    .filter({ hasText: `droppable area ${keys[0]}` })
    .waitFor({ state: 'attached' });
  await a.mouse.up();
  await a.getByText('模块顺序已调整').first().waitFor();
  // A pointer drop suppresses the following click. Let the reordered list settle first.
  await a.getByText('· Legacy weekly', { exact: true }).evaluate(async node => {
    await new Promise(resolve => requestAnimationFrame(resolve));
    const row = node.closest('div.relative') ?? document.body;
    await Promise.allSettled(
      row
        .getAnimations({ subtree: true })
        .filter(animation => animation.effect?.getTiming().iterations === 1)
        .map(animation => animation.finished),
    );
  });
  await a.route(
    '**/api/admin/home-config',
    r =>
      r.fulfill({
        status: 503,
        json: { success: false, error: '暂时无法保存' },
      }),
    { times: 1 },
  );
  await save('保存配置', 503);
  await a.getByText('暂时无法保存').waitFor();
  assert.deepEqual((await read()).modules, before.modules);
  await save();
  const reordered = await read();
  assert.deepEqual(
    reordered.modules.map(m => m.id),
    [keys[1], keys[0]],
  );
  assert.equal(reordered.modules[0].config.extra, 'keep');
  assert.equal((await a.request.put(home, { data: before })).status(), 409);
  await a.reload();
  await edit.first().click();
  await fill('英文', { 副标题: 'New arrivals' });
  await press(dialog, '保存配置');
  await dialog.waitFor({ state: 'hidden' });
  await save();
  assert.equal(
    (await read()).modules[0].translations['zh-CN'].subtitle,
    '人气单品',
  );
  const translate = async (title, zh, en) => {
    await press(a, title + '翻译');
    await fill('中文', zh);
    await fill('英文', en);
    await press(dialog, '保存翻译');
    await dialog.waitFor({ state: 'hidden' });
  };
  await a.goto('/admin/home-config/banners');
  await translate(
    '轮播图',
    { 图片地址: '/home-test-zh.svg', 图片替代文本: '中文横幅' },
    { 图片地址: '/home-test-en.svg', 图片替代文本: 'English banner' },
  );
  assert.equal(
    (
      await a.request.patch('/api/admin/home-banners?id=' + banner.id, {
        data: { linkUrl: '//invalid.example' },
      })
    ).status(),
    400,
  );
  await a.goto('/admin/settings');
  await translate(
    '页脚品牌介绍',
    { 介绍: '关于小店' },
    { 介绍: 'About our shop' },
  );
  await a.getByRole('tab', { name: '商详配置' }).click();
  await translate(
    '商详',
    { 分享标题: '分享本周精选', 评价标题: '买家心得', 推荐标题: '搭配商品' },
    {
      分享标题: 'Share our picks',
      评价标题: 'Buyer notes',
      推荐标题: 'Pair with',
    },
  );
  await a.getByRole('tab', { name: '公告管理' }).click();
  await translate(
    '公告',
    { 标题: '活动提醒', 公告正文: '本周新品到货' },
    { 标题: 'Shop update', 公告正文: 'New this week' },
  );
  console.log(
    'Campaign editing, preview, keyboard input and drag reorder, stale version, retry, English-only edit OK',
  );
  const change = async zh => {
    await press(page, zh ? 'Change language' : '切换语言');
    await page
      .getByRole('menuitem', { name: zh ? /中文/ : /English/ })
      .press('Enter');
    await page.locator(`html[lang="${zh ? 'zh-CN' : 'en-US'}"]`).waitFor();
  };
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto('/en-US');
  for (const zh of [false, true]) {
    if (zh) {
      await change(true);
      await page.setViewportSize({ width: 390, height: 844 });
    }
    const name = zh ? '本周精选' : 'Weekly Picks';
    const region = page.getByRole('region', { name });
    await region.waitFor();
    assert.equal(
      await page.locator('main section[aria-label] h2').first().innerText(),
      name,
    );
    await region.getByText(zh ? '人气单品' : 'New arrivals').waitFor();
    await region
      .getByRole('link', { name: zh ? '查看本周' : 'Browse picks' })
      .waitFor();
    await region.locator(`a[href="/${zh ? 'zh-CN' : 'en-US'}/products/home-test-1"]`).first().waitFor();
    await page.getByRole('region', { name: '精选商品' }).waitFor();
    await page
      .getByText(zh ? '本周新品到货' : 'New this week', { exact: true })
      .first()
      .waitFor();
    await page
      .locator('footer')
      .getByText(zh ? '关于小店' : 'About our shop')
      .waitFor();
    const img = page.getByRole('img', {
      name: zh ? '中文横幅' : 'English banner',
      exact: true,
    });
    await img.waitFor();
    assert.equal(
      await img.evaluate(e => e.src),
      new URL(zh ? '/home-test-zh.svg' : '/home-test-en.svg', page.url()).href,
    );
    await page.waitForFunction(
      () =>
        document.querySelector('main img[src$=".svg"]')?.naturalWidth === 480,
    );
  }
  await page.goto('/products/' + ids[0]);
  for (const zh of [true, false]) {
    if (!zh) {
      await page.setViewportSize({ width: 1280, height: 844 });
      await change(false);
    }
    await page
      .getByRole('tab', { name: zh ? /买家心得/ : /Buyer notes/ })
      .waitFor();
    await page
      .getByRole('heading', { name: zh ? '搭配商品' : 'Pair with' })
      .waitFor();
    await press(page, zh ? '分享' : 'Share');
    await page
      .getByText(zh ? '分享本周精选' : 'Share our picks', { exact: true })
      .waitFor();
    await page.keyboard.press('Escape');
  }
  await a.goto('/admin/home-config');
  await a.getByRole('switch', { name: '启用商品模块' }).first().click();
  await save();
  const patch = async (revision, translations) =>
    (
      await a.request.put(endpoint, {
        data: { resource: 'banner:' + banner.id, revision, translations },
      })
    ).status();
  assert.equal(await patch(0, {}), 409);
  assert.equal(
    await patch(1, { 'en-US': { imageUrl: '//invalid.example' } }),
    400,
  );
  assert.equal(await patch(1, { 'en-US': { imageUrl: '' } }), 200);
  await page.goto('/en-US');
  await page.getByRole('region', { name: '精选商品' }).waitFor();
  assert.equal(
    await page.getByRole('region', { name: 'Weekly Picks' }).count(),
    0,
  );
  assert.equal(
    await page
      .getByRole('img', { name: 'English banner' })
      .evaluate(e => e.src),
    new URL(banner.imageUrl, page.url()).href,
  );
  await page.goto('/zh-CN');
  await page.getByRole('region', { name: '精选商品' }).waitFor();
  assert.equal(await page.getByRole('region', { name: '本周精选' }).count(), 0);
  assert.equal(
    await page.getByRole('img', { name: '中文横幅' }).evaluate(e => e.src),
    new URL('/home-test-zh.svg', page.url()).href,
  );
  console.log(
    'Weekly Picks, custom legacy title, bilingual banner/alt, announcement, footer, recommendations, reviews, share, disabled and image fallback OK',
  );
};
