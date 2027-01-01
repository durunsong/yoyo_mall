const { chromium } = require('playwright');
const submitLogin = require('./submit-login.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_cart_test');
assert.equal(process.env.YOYO_CART_TEST, '1');
const prisma = createPrisma();
async function seed() {
  const key = randomUUID();
  const product = await prisma.product.create({
    data: {
      name: 'A',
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
const base = 'http://127.0.0.1:35005';
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ baseURL: base, locale: 'en-US' });
  ctx.setDefaultTimeout(8000);
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    return u.origin === base && !u.pathname.startsWith('/_next/image')
      ? r.continue()
      : r.abort();
  });
  const id = await seed();
  const a = await ctx.newPage();
  const c = await ctx.newPage();
  const product = '/products/' + id;
  const add = p =>
    p.getByRole('button', { name: /Add to Cart|加入购物车/i }).first();
  const drawer = p => p.getByRole('dialog');
  const badge = (p, n) =>
    p
      .locator('button[aria-label="Open cart"]')
      .filter({ hasText: String(n) })
      .first()
      .waitFor({ state: 'attached' });
  try {
    const email = `${randomUUID()}@example.invalid`,
      password = randomUUID();
    const register = await ctx.request.post('/api/auth/register', {
      data: { email, name: 'Cart Test', password },
    });
    assert.equal(register.status(), 201);
    await a.goto(product, { waitUntil: 'domcontentloaded' });
    await a
      .getByRole('button', { name: /^Login$|^登录$/ })
      .first()
      .click();
    await a.locator('#login-email').fill(email);
    await a.locator('#login-password').fill(password);
    await submitLogin(a, base);
    console.log('local registration + login OK');
    const ready = c.waitForResponse(
      r => r.url() === base + '/api/cart' && r.status() === 200,
    );
    await c.goto(product, { waitUntil: 'domcontentloaded' });
    await ready;
    await Promise.all([add(a).click(), add(c).click()]);
    for (const p of [a, c]) {
      await badge(p, 2);
      await p.locator('#header-cart-target').click();
      await drawer(p).locator('[role=spinbutton][aria-valuenow="2"]:enabled').waitFor();
    }
    console.log(
      'two product pages → concurrent adds → both badges and drawers = 2',
    );
    const edit = drawer(c).getByRole('spinbutton');
    await edit.fill('1');
    await edit.press('Escape');
    assert.equal(await edit.inputValue(), '2');
    assert.equal(await drawer(c).getAttribute('data-state'), 'open');
    await c.keyboard.press('Escape');
    await drawer(c).waitFor({ state: 'hidden' });
    await c.goto('/cart', { waitUntil: 'domcontentloaded' });
    await c.locator('main').locator('[role=spinbutton][aria-valuenow="2"]:enabled').waitFor();
    let release;
    const paused = new Promise(r => (release = r));
    await a.route(
      '**/api/cart/*',
      async r => {
        if (r.request().method() === 'PUT') await paused;
        await r.continue();
      },
      { times: 1 },
    );
    const quantity = drawer(a).getByRole('spinbutton');
    await quantity.fill('3');
    await quantity.press('Enter');
    await drawer(a).getByRole('status').waitFor();
    assert.equal(await drawer(a).locator('a[href="/checkout"]').count(), 0);
    const cart = c.locator('main');
    await cart.getByRole('status').filter({ hasText: 'Loading' }).waitFor();
    assert.equal(await cart.locator('a[href="/checkout"]').count(), 0);
    release();
    await drawer(a).locator('[role=spinbutton][aria-valuenow="3"]:enabled').waitFor();
    await c.locator('main').locator('[role=spinbutton][aria-valuenow="3"]:enabled').waitFor();
    await badge(c, 3);
    console.log('slow PUT blocks checkout, other tab synchronized');
    const bad = a.waitForResponse(
      r => r.request().method() === 'PUT' && r.status() === 400,
    );
    await drawer(a).getByRole('button', { name: 'Increase quantity' }).click();
    await bad;
    await drawer(a).locator('[role=spinbutton][aria-valuenow="3"]:enabled').waitFor();
    console.log('stock failure → 3');
    await c.route('**/api/cart', r => r.abort('internetdisconnected'), {
      times: 1,
    });
    await c.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await c.getByRole('button', { name: 'Retry', exact: true }).first().click();
    await c.locator('main').getByText('A', { exact: true }).first().waitFor();
    assert.equal(new URL(c.url()).pathname, '/checkout');
    console.log('failed restore + retry on /checkout → A');
    await drawer(a).getByRole('button', { name: 'Remove A' }).click();
    await c.waitForURL('**/cart');
    await c.getByText('Your cart is empty', { exact: true }).first().waitFor();
    await c.reload({ waitUntil: 'domcontentloaded' });
    await c.getByText('Your cart is empty', { exact: true }).first().waitFor();
    console.log(
      'confirmed removal → other tab navigates to real empty cart → persists on refresh',
    );
    await require('./cart-market.cjs')(prisma, ctx, a, c, email);
  } finally {
    await b.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
