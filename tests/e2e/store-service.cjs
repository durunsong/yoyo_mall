const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.match(db.pathname, /^\/yoyo_support_test(?:_\d+)?$/);
assert.equal(process.env.YOYO_SUPPORT_TEST, '1');
const prisma = createPrisma();
const base = 'http://127.0.0.1:35009';
async function login(page, context) {
  const email = `${randomUUID()}@example.invalid`;
  const password = randomUUID();
  assert.equal(
    (
      await context.request.post('/api/auth/register', {
        data: { email, name: 'Service test', password },
      })
    ).status(),
    201,
  );
  await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  await page.goto('/en-US');
  await page
    .getByRole('button', { name: /^Login$|^登录$/ })
    .first()
    .click();
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  const reload = page.waitForEvent(
    'framenavigated',
    frame => frame === page.mainFrame(),
  );
  const loaded = page.waitForResponse(
    r => r.url() === base + '/api/cart' && r.status() === 200,
  );
  await page.locator('form:has(#login-email) button[type=submit]').click();
  await Promise.all([loaded, reload]);
  await page.waitForLoadState('domcontentloaded');
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ baseURL: base, locale: 'en-US' });
  ctx.setDefaultTimeout(12000);
  const value = 'reviewed@example.invalid';
  const policies = {
    'en-US': {
      shipping: ['Test area', 'Test fees', 'Test timing'],
      returns: ['Test conditions', 'Test steps'],
      privacy: ['Test privacy'],
      terms: ['Test terms'],
    },
    'zh-CN': {
      shipping: ['测试范围', '测试费用', '测试时效'],
      returns: ['测试条件', '测试步骤'],
      privacy: ['测试隐私'],
      terms: ['测试条款'],
    },
  };
  let fixture = false;
  const route = r => {
    const u = new URL(r.request().url());
    if (u.origin !== base || u.pathname.startsWith('/_next/image'))
      return r.abort();
    if (fixture && u.pathname === '/api/footer-config')
      return r.fulfill({
        json: {
          sections: [],
          socials: [],
          contacts: [{ id: 'one', type: 'email', value }],
          policies,
        },
      });
    return r.continue();
  };
  await ctx.route('**/*', route);
  const a = await ctx.newPage();
  try {
    await login(a, ctx);
    await a.goto('/admin/footer-config');
    const checklist = a.getByRole('region', { name: '服务资料发布核对' });
    await checklist.getByText(/发布验收阻断/).waitFor();
    // Both locales already ship with four reviewed policies each.
    assert.deepEqual(await checklist.locator('li').allTextContents(), [
      '缺少已核验且启用的邮箱或电话',
    ]);
    const initial = await (await ctx.request.get('/api/footer-config')).json();
    for (const locale of Object.keys(policies))
      assert.deepEqual(
        Object.keys(initial.policies[locale]).sort(),
        Object.keys(policies[locale]).sort(),
      );
    await a.getByRole('tab', { name: '联系信息' }).click();
    await a.getByRole('button', { name: '添加联系方式' }).click();
    await a.locator('#contact-label').fill('Test service');
    await a.locator('#contact-value').fill('not-approved@example.invalid');
    const saved = a.waitForResponse(
      r =>
        r.url().endsWith('/api/admin/footer-contacts') &&
        r.request().method() === 'POST',
    );
    await a.getByRole('dialog').getByRole('button', { name: '保存' }).click();
    assert.equal((await saved).status(), 201);
    assert.equal(
      (await (await ctx.request.get('/api/footer-config')).json()).contacts
        .length,
      0,
    );
    const customer = await browser.newContext({
      baseURL: base,
      locale: 'en-US',
    });
    customer.setDefaultTimeout(12000);
    const page = await customer.newPage();
    await customer.route('**/*', route);
    await page.goto('/contact');
    const main = page.getByRole('main');
    await main
      .getByText('No verified contact details are available.')
      .waitFor();
    assert.doesNotMatch(
      await page.locator('body').innerText(),
      /555\)|Business Street|support@yoyomall|not-approved|正式内容/,
    );
    await prisma.$transaction(
      async tx => {
        await tx.$executeRaw`LOCK TABLE footer_contacts IN ACCESS EXCLUSIVE MODE`;
        await page.reload({ waitUntil: 'domcontentloaded' });
        await main.getByRole('button', { name: 'Try again' }).waitFor();
      },
      { timeout: 18000 },
    );
    fixture = true;
    await main.getByRole('button', { name: 'Try again' }).press('Enter');
    await main.getByRole('link', { name: value }).waitFor();
    const footer = page.getByRole('contentinfo');
    await footer.getByText(value).waitFor();
    assert.equal(page.url(), base + '/contact');
    console.log(
      'real admin + unapproved data hidden + timeout, same-page retry using isolated response OK',
    );
    for (const [locale, copy] of Object.entries(policies)) {
      await page.goto('/' + locale);
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 844 });
        for (const [slug, paragraphs] of Object.entries({
          ...copy,
          contact: [value],
        })) {
          await footer.locator('a[href="/support"]').press('Enter');
          await page.waitForURL(base + '/support');
          const link = main.locator(`a[href="/${slug}"]`);
          assert.equal(
            await link.innerText(),
            await footer.locator(`a[href="/${slug}"]`).innerText(),
          );
          await link.press('Enter');
          await page.waitForURL(base + '/' + slug);
          for (const text of paragraphs)
            await main.getByText(text, { exact: true }).waitFor();
          assert.ok(await main.evaluate(e => e.scrollWidth <= e.clientWidth));
          assert.equal(await footer.locator('a[href="/careers"]').count(), 0);
        }
        console.log('fixture policies and keyboard navigation', locale, width);
      }
    }
    delete policies['zh-CN'].returns;
    await page.goto('/returns');
    await main.getByText('暂无中文版本。').waitFor();
    assert.doesNotMatch(await main.innerText(), /Test steps/);
    console.log('missing locale not substituted');
    fixture = false;
    await require('./service-releases.cjs')(prisma, a, page);
    await require('./store-pages.cjs')(prisma, a, page);
    const reviewer=await browser.newContext({baseURL:base,locale:'en-US'});
    await reviewer.route('**/*',route);
    const manager=await reviewer.newPage();
    await login(manager,reviewer);
    await require('./localized-store-pages.cjs')(prisma,a,page,manager);
  } finally {
    await browser.close();
    await prisma.$disconnect();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
