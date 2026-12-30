const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');

module.exports = async (prisma, base, member) => {
  assert.equal(
    (
      await member.request.put('/api/admin/service-releases', { data: {} })
    ).status(),
    403,
  );
  const endpoint = '/api/admin/settings';
  const prompts = '/api/admin/search-prompts';
  assert.equal((await member.request.get(prompts)).status(), 403);
  assert.equal((await member.request.put(prompts, { data: {} })).status(), 403);
  assert.equal(
    (
      await member.request.put('/api/admin/campaign-copy', { data: {} })
    ).status(),
    403,
  );
  assert.equal(
    (await member.request.post('/api/announcements', { data: {} })).status(),
    403,
  );
  assert.equal(
    (
      await member.request.put(endpoint, {
        data: { defaultLanguage: 'en-US' },
      })
    ).status(),
    403,
  );
  await adminSession(prisma, base, async ({ a, ctx }) => {
    const customer = await member
      .context()
      .browser()
      .newPage({ baseURL: base, locale: 'fr-FR' });
    customer.setDefaultTimeout(10000);
    await customer.route('**/*', r =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
    );
    assert.equal(
      (await customer.request.put(endpoint, { data: {} })).status(),
      401,
    );
    const open = async () => {
      await a.goto('/admin/settings');
      await a.getByRole('heading', { name: '国际化管理' }).waitFor();
    };
    const save = async () => {
      const pending = a.waitForResponse(
        r => r.url() === base + endpoint && r.request().method() === 'PUT',
      );
      await a
        .getByRole('button', { name: '保存设置', exact: true })
        .press('Enter');
      assert.equal((await pending).status(), 200);
    };
    const visit = async (path, lang) => {
      const response = await customer.goto(path, {
        waitUntil: 'domcontentloaded',
      });
      if (path === '/')
        await customer.waitForURL(`**/${lang}`, { waitUntil: 'load' });
      assert.equal(response.status(), 200);
      assert.match(
        await (await customer.request.get(customer.url())).text(),
        new RegExp(`<html[^>]*lang="${lang}"`),
      );
      await customer.locator(`html[lang="${lang}"]`).waitFor();
    };
    await open();
    await a.getByLabel('新语言代码').fill('fr-FR');
    await a.getByRole('button', { name: '添加草稿' }).press('Enter');
    await a.getByLabel('zh-CN 默认语言').check();
    await a.getByLabel('zh-CN 站点描述').fill('书架商店');
    await a.getByRole('button', { name: '上移 en-US' }).press('Enter');
    await save();
    await open();
    await a.getByText('缺译 1 项', { exact: true }).waitFor();
    await a.getByText('en-US → zh-CN', { exact: true }).waitFor();
    const read = () =>
      prisma.systemSettings.findUnique({
        where: { id: 'global' },
        select: { languageDirectory: true, defaultLanguage: true },
      });
    const before = await read();
    const entries = before.languageDirectory;
    assert.deepEqual(
      entries.map(e => e.code),
      ['en-US', 'zh-CN', 'fr-FR'],
    );
    for (const invalid of [
      [...entries, entries[0]],
      entries.map(e => (e.code === 'zh-CN' ? { ...e, state: 'disabled' } : e)),
      entries.map(e => ({ ...e, state: 'published' })),
    ]) {
      const result = await ctx.request.put(endpoint, {
        data: { defaultLanguage: 'zh-CN', languageDirectory: invalid },
      });
      assert.equal(result.status(), 400);
      assert.deepEqual(await read(), before);
    }
    assert.equal(before.defaultLanguage, 'zh-CN');
    await visit('/', 'zh-CN');
    await visit('/en-US', 'en-US');
    await customer
      .locator('meta[name=description][content="书架商店"]')
      .waitFor({ state: 'attached' });
    await visit('/', 'en-US');
    await customer.waitForLoadState('networkidle');
    const languageButton = customer.getByRole('button', {
      name: 'Change language',
      exact: true,
    });
    assert.equal(await languageButton.count(), 1);
    await languageButton.click();
    const menu = customer.getByRole('menuitem');
    await menu.first().waitFor();
    assert.equal(await menu.count(), 2);
    await customer.keyboard.press('Escape');
    await a.setViewportSize({ width: 390, height: 844 });
    await a.getByLabel('en-US 站点名称').fill('Shelf Works');
    await a.getByLabel('en-US 站点描述').fill('Bookcase store');
    await save();
    await open();
    await a.getByText('缺译 0 项', { exact: true }).waitFor();
    await customer.reload();
    await customer
      .locator('meta[name=description][content="Bookcase store"]')
      .waitFor({ state: 'attached' });
    await customer.locator('footer img[alt="Shelf Works"]').waitFor();
    assert.equal(
      (await prisma.systemSettings.findUnique({ where: { id: 'global' } }))
        .siteName,
      'Yobuy',
    );
    const stale = await ctx.request.get(endpoint);
    const { updatedAt } = (await stale.json()).data;
    await a.getByLabel('en-US 发布状态').selectOption('disabled');
    await save();
    const withdrawn = await read();
    const oldEdit = await ctx.request.put(endpoint, {
      data: { ...before, updatedAt, siteName: 'Stale' },
    });
    assert.equal(oldEdit.status(), 409);
    assert.deepEqual(await read(), withdrawn);
    assert.equal(
      (await ctx.request.put(endpoint, { data: { siteName: '  ' } })).status(),
      400,
    );
    const oldClient = await ctx.request.put(endpoint, {
      data: { defaultLanguage: 'en-US' },
    });
    assert.equal(oldClient.status(), 400);
    await customer.reload();
    await customer.waitForURL('**/zh-CN');
    await visit('/en-US?q=kept', 'zh-CN');
    assert.equal(new URL(customer.url()).search, '?q=kept');
    assert.equal(
      await customer.getByRole('button', { name: '切换语言' }).count(),
      0,
    );
    assert.equal((await customer.goto('/fr-FR')).status(), 404);
    await a.locator('#siteDescription').fill('');
    await a.getByLabel('zh-CN 站点描述').fill('');
    await save();
    await visit('/zh-CN', 'zh-CN');
    await customer.waitForLoadState('networkidle');
    assert.equal(await customer.locator('meta[name=description]').count(), 0);
    await prisma.$executeRaw`ALTER TABLE system_settings RENAME TO unavailable_settings`;
    try {
      const outage = await customer.request.get('/en-US', { maxRedirects: 0 });
      assert.equal(outage.status(), 503);
      assert.match(outage.headers()['cache-control'], /no-store/);
    } finally {
      await prisma.$executeRaw`ALTER TABLE unavailable_settings RENAME TO system_settings`;
    }
    await visit('/en-US', 'zh-CN');
    console.log(
      'Language publication, role guard, atomic rejection, fallback, republish, old URLs OK',
    );
  });
};
