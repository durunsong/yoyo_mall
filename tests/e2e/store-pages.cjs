const assert = require('node:assert/strict');
module.exports = async (db, a, page) => {
  const endpoint = '/api/admin/store-pages';
  const origin = new URL(a.url()).origin;
  const path = '/pages/size-guide';
  const en = {
    locale: 'en-US',
    title: 'Size guide',
    body: 'Measure yourself first',
    image: '/icons/web-logo.svg',
    alt: 'Measuring tape',
  };
  const zh = {
    locale: 'zh-CN',
    title: '量体指南',
    body: '请先测量尺寸',
    image: '/icons/share.svg',
    alt: '量体示意图',
  };
  const next = { ...en, image: '/icons/web-icon.svg', alt: 'New chart' };
  for (const countryCode of ['GB', 'US'])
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
          create: { name: 'Local', code: countryCode + '-pages', baseFee: 0 },
        },
      },
    });
  await a.goto('/admin/footer-config');
  const form = a.getByRole('region', { name: '自定义页面' });
  const choose = form.getByLabel('选择页面');
  const press = async (name, message) => {
    const done = a.waitForResponse(
      r => r.url().endsWith(endpoint) && r.request().method() === 'POST',
    );
    await form.getByRole('button', { name, exact: true }).press('Enter');
    const res = await done;
    assert.equal(res.status(), 200, await res.text());
    await form.getByText(message, { exact: true }).waitFor();
    return res.json();
  };
  const save = () => press('保存页面草稿', '草稿已保存，尚未发布');
  const publish = () => press('发布页面', '页面和导航已发布');
  const upload = async copy => {
    await a.route(
      '**/api/upload',
      r => r.fulfill({ json: { success: true, urls: [copy.image] } }),
      { times: 1 },
    );
    await form.locator('input[type=file]').setInputFiles({
      name: 'size.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    await form.getByLabel('移除图片 1').waitFor();
    await form.getByLabel('图片替代文本').fill(copy.alt);
  };
  const draft = async copy => {
    await choose.selectOption('');
    await form.getByLabel('页面市场').selectOption('GB');
    await form.getByLabel('页面语言').selectOption(copy.locale);
    await form.getByLabel('路径 /pages/').fill('size-guide');
    await form.getByLabel('页面标题与导航名称').fill(copy.title);
    await form.getByLabel('页面正文').fill(copy.body);
    await upload(copy);
    await form.getByText('预览页面和导航', { exact: true }).click();
    await form.getByRole('heading', { name: copy.title }).waitFor();
    await form.getByText('预览页面和导航', { exact: true }).click();
    return save();
  };
  const visit = async (country, copy, visible) => {
    const mobile = copy === zh;
    await page.setViewportSize({ width: mobile ? 390 : 1440, height: 844 });
    await page
      .context()
      .addCookies([{ name: 'shopping', value: country + '.USD', url: origin }]);
    const loaded = page.waitForResponse(
      r =>
        r.url().endsWith('/api/footer-config') &&
        r.status() === 200 &&
        r.request().headers().referer === origin + '/' + copy.locale,
    );
    await page.goto('/' + copy.locale);
    const links = (await (await loaded).json()).pages;
    const foot = page.getByRole('contentinfo');
    const link = root =>
      root.getByRole('link', { name: copy.title, exact: true });
    if (!visible) {
      assert.ok(!links.some(l => l.href === path));
      assert.equal(await page.locator(`a[href="${path}"]`).count(), 0);
      return;
    }
    await link(foot).waitFor();
    assert.equal(await link(foot).getAttribute('href'), path);
    if (mobile)
      await page
        .getByRole('button', { name: '菜单', exact: true })
        .press('Enter');
    const head = link(
      mobile ? page.getByRole('dialog') : page.locator('header'),
    );
    await head.waitFor();
    assert.equal(await head.getAttribute('href'), path);
    await (mobile ? head : link(foot)).press('Enter');
    await page.waitForURL(origin + path);
    const article = page.locator('article');
    await article.getByRole('heading', { name: copy.title }).waitFor();
    await article.getByText(copy.body).waitFor();
    const image = article.getByAltText(copy.alt);
    assert.equal(await image.getAttribute('src'), copy.image);
    await image.scrollIntoViewIfNeeded();
    await page.waitForFunction(src => {
      const img = document.querySelector('article img');
      return (
        img?.getAttribute('src') === src && img.complete && img.naturalWidth > 0
      );
    }, copy.image);
    assert.ok(
      await image.evaluate(async img => {
        await img.decode();
        return img.naturalWidth > 0;
      }),
    );
  };
  assert.equal((await page.request.get(endpoint)).status(), 401);
  const english = await draft(en);
  await visit('GB', en, false);
  await publish();
  await draft(zh);
  await publish();
  await visit('GB', en, true);
  await visit('GB', zh, true);
  await visit('US', en, false);
  const data = {
    ...en,
    slug: 'size-guide',
    scope: 'GB',
    header: true,
    footer: true,
    order: 1,
  };
  for (const [patch, code] of [
    [{}, 409],
    [{ slug: 'privacy' }, 400],
    [{ href: 'javascript:void(0)' }, 400],
  ])
    assert.equal(
      (
        await a.request.post(endpoint, {
          data: { action: 'save', data: { ...data, ...patch } },
        })
      ).status(),
      code,
    );
  await choose.selectOption(english.id);
  await form.getByLabel('移除图片 1').click();
  await upload(next);
  await save();
  assert.equal(
    (
      await a.request.post(endpoint, {
        data: { action: 'publish', id: english.id, revision: 1, published: 1 },
      })
    ).status(),
    409,
  );
  await visit('GB', en, true);
  await publish();
  await visit('GB', next, true);
  await visit('GB', zh, true);
  await form.getByText('素材库与版本引用', { exact: true }).click();
  const old = form.getByRole('link', { name: /v1 · Measuring tape/ });
  assert.equal(await old.getAttribute('href'), en.image);
  assert.equal((await a.request.get(en.image)).status(), 200);
  const del = '/api/upload/delete';
  const options = { data: { keys: [en.image.slice(1), zh.image.slice(1)] } };
  assert.equal((await page.request.delete(del, options)).status(), 401);
  assert.equal((await a.request.delete(del, options)).status(), 409);
  await press('撤下页面', '页面已下线，导航入口已撤下');
  await visit('GB', en, false);
  assert.doesNotMatch(
    await (await page.request.get(path)).text(),
    /Measure yourself first/,
  );
  await visit('GB', zh, true);
  console.log(
    'Store pages: bilingual header/footer, mobile and keyboard, market isolation, drafts, conflicts, reserved links, image history and withdrawal OK',
  );
};
