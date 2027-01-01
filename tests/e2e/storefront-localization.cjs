const { chromium } = require('playwright');
const submitLogin = require('./submit-login.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_locale_test');
assert.equal(process.env.YOYO_LOCALE_TEST, '1');
const prisma = createPrisma();
async function seed(name) {
  const key = randomUUID();
  const product = await prisma.product.create({
    data: {
      name,
      price: 12,
      sku: key,
      slug: key,
      status: 'PUBLISHED',
      category: { create: { name: key, slug: key } },
      inventory: { create: { quantity: 4, reservedQuantity: 1 } },
    },
  });
  return product.id;
}
const base = 'http://localhost:35006';
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ baseURL: base, locale: 'zh-CN' });
  ctx.setDefaultTimeout(8000);
  const localOnly = r => {
    const u = new URL(r.request().url());
    return u.origin === base && !u.pathname.startsWith('/_next/image')
      ? r.continue()
      : r.abort();
  };
  await ctx.route('**/*', localOnly);
  const keyword = 'Local' + randomUUID().slice(0, 8);
  const ids = await Promise.all([1, 2, 3].map(n => seed(keyword + ' ' + n)));
  const id = ids[0];
  const a = await ctx.newPage();
  await prisma.marketConfig.upsert({
    where: { countryCode: 'US' },
    update: {},
    create: {
      countryCode: 'US',
      countryName: 'Test',
      currency: 'USD',
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 300,
      shippingZones: {
        create: { code: randomUUID(), name: 'Local test', baseFee: 0 },
      },
    },
  });
  const product = '/products/' + id;
  async function login(page, context) {
    const email = `${randomUUID()}@example.invalid`;
    const password = randomUUID();
    const registration = await context.request.post('/api/auth/register', {
      data: { email, name: 'Shipping Test', password },
    });
    assert.equal(registration.status(), 201);
    await page.goto(product, { waitUntil: 'domcontentloaded' });
    await page
      .getByRole('button', { name: /^Login$|^登录$/ })
      .first()
      .click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    await submitLogin(page, base);
  }
  const lang = async locale => {
    await a.locator(`html[lang="${locale}"]`).waitFor();
    await a.waitForFunction(
      title => document.title.includes(title),
      new URL(a.url()).pathname.includes('/products/')
        ? locale === 'en-US'
          ? 'Product details'
          : '商品详情'
        : new URL(a.url()).pathname.endsWith('/products')
          ? locale === 'en-US'
            ? 'Product List'
            : '商品列表'
          : locale === 'en-US'
            ? 'Online Store'
            : '跨境电商',
    );
    assert.doesNotMatch(
      await a.locator('body').innerText(),
      /resetFilters|noProducts|freeShippingDesc|noReviewsYet|actions\.processing/,
    );
  };
  const change = async next => {
    const current = next === 'zh-CN' ? 'Change language' : '切换语言';
    await a.getByRole('button', { name: current, exact: true }).press('Enter');
    const item = a.getByRole('menuitem', {
      name: next === 'zh-CN' ? /中文/ : /English/,
    });
    await item.focus();
    await item.press('Enter');
    await lang(next);
  };
  const go = async path => a.goto(path, { waitUntil: 'domcontentloaded' });
  try {
    await a.addInitScript(() => {
      if (!localStorage.getItem('locale'))
        localStorage.setItem('locale', 'zh-CN');
    });
    await go('/products?search=old');
    await lang('zh-CN');
    await go('/en-US');
    await lang('en-US');
    await a.reload({ waitUntil: 'domcontentloaded' });
    await lang('en-US');
    const bad = await go('/english-unknown');
    assert.equal(bad.status(), 404);
    await login(a, ctx);
    await go('/products?search=' + keyword + '&page=2&limit=1');
    await lang('en-US');
    const selected = a.locator('main a[href*="/products/"]').first();
    await selected.waitFor();
    const link = await selected.getAttribute('href');
    const url = a.url();
    await change('zh-CN');
    assert.equal(a.url(), url);
    const translated = link.replace('/en-US/', '/zh-CN/');
    assert.equal(await selected.getAttribute('href'), translated);
    await a.getByRole('button', { name: '重置筛选' }).waitFor();
    console.log(
      'explicit locale, unknown path, keyboard switch with filters/page/link preserved OK',
    );
    await selected.click();
    await a.waitForURL(base + translated);
    await lang('zh-CN');
    await a
      .getByRole('main')
      .getByText('请在结算时根据收货地址确认运费。')
      .waitFor();
    await a.getByRole('tab', { name: /评价/ }).click();
    await a.getByText('该商品暂无评价', { exact: true }).waitFor();
    await change('en-US');
    await a.getByText('No reviews yet', { exact: true }).waitFor();
    await a
      .getByRole('main')
      .getByText('Check shipping costs for your address at checkout.')
      .waitFor();
    const added = a.waitForResponse(
      r => r.url() === base + '/api/cart' && r.request().method() === 'POST',
    );
    await a
      .getByRole('button', { name: 'Add to Cart', exact: true })
      .first()
      .click();
    assert.equal((await added).ok(), true);
    await go('/cart');
    await a
      .locator('main')
      .getByRole('button', { name: 'Proceed to Checkout' })
      .click();
    await a.waitForURL('**/checkout');
    await lang('en-US');
    await a.locator('#firstName').fill('Local');
    await change('zh-CN');
    assert.equal(await a.locator('#firstName').inputValue(), 'Local');
    await a.locator('#country').selectOption('US');
    await a.getByRole('button', { name: '核对费用' }).press('Enter');
    await a.getByText('请检查标出的信息，填写有效的内容。').first().waitFor();
    assert.doesNotMatch(
      await a.locator('main').innerText(),
      /checkout\.(fields|shipping|quote)\./,
    );
    assert.equal(await prisma.translationTask.count(), 0);
    console.log(
      'E5: language switch kept form input, invalid address localized, no translation tasks',
    );
    await a.reload({ waitUntil: 'domcontentloaded' });
    await lang('zh-CN');
    await a.locator('main').getByText(new RegExp(keyword)).first().waitFor();
    assert.match(await a.locator('main').innerText(), /\$12/);
    console.log(
      'empty reviews, shipping, add to cart and checkout USD after switch + refresh OK',
    );
    await go('/products?search=absent-' + keyword);
    await a
      .getByRole('heading', { name: '没有符合条件的商品', exact: true })
      .waitFor();
    await a.setViewportSize({ width: 390, height: 844 });
    await a.getByRole('button', { name: '菜单', exact: true }).press('Enter');
    await change('en-US');
    await a.locator('[role=menu]').waitFor({ state: 'detached' });
    await a.getByRole('dialog').waitFor();
    await a.keyboard.press('Escape');
    await a.locator('[role=dialog]').waitFor({ state: 'detached' });
    await a
      .getByRole('heading', { name: 'No products found', exact: true })
      .waitFor();
    await a
      .getByRole('button', { name: 'Open cart', exact: true })
      .first()
      .waitFor();
    console.log(
      'mobile keyboard, named shopping controls and bilingual empty list OK',
    );
    await require('./shopping-preferences.cjs')(prisma, base, b, login);
    await require('./language-publication.cjs')(prisma, base, a);
  } finally {
    await b.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
