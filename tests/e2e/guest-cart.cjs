const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_guest_test');
assert.equal(process.env.YOYO_GUEST_TEST, '1');
const prisma = new PrismaClient();
const base = 'http://localhost:35012';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ baseURL: base, locale: 'en-US' });
  ctx.setDefaultTimeout(10000);
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    return u.origin === base && !u.pathname.startsWith('/_next/image')
      ? route.continue()
      : route.abort();
  });
  try {
    const key = randomUUID();
    const name = 'Guest' + key.slice(0, 7);
    const product = await prisma.product.create({
      data: {
        name,
        price: 12,
        sku: key,
        slug: key,
        status: 'PUBLISHED',
        category: { create: { name, slug: key } },
        inventory: { create: { quantity: 6 } },
      },
    });
    const page = await ctx.newPage();
    const go = path => page.goto(path, { waitUntil: 'domcontentloaded' });
    const button = name => page.getByRole('button', { name, exact: true });
    const main = page.locator('main');
    const login = async (label, existing) => {
      const email = `${randomUUID()}@example.invalid`,
        password = randomUUID();
      assert.equal(
        (
          await ctx.request.post('/api/auth/register', {
            data: { name: label, email, password },
          })
        ).status(),
        201,
      );
      const { id } = await prisma.user.findUniqueOrThrow({ where: { email } });
      if (existing)
        await prisma.cartItem.create({
          data: { userId: id, productId: product.id, quantity: 1 },
        });
      await page.locator('#login-email').fill(email);
      await page.locator('#login-password').fill(password);
      await page.locator('form:has(#login-email) button[type=submit]').click();
      return id;
    };
    for (const [i, path] of [
      '/en-US',
      `/products?search=${name}`,
      `/products/${product.id}`,
    ].entries()) {
      console.log('entry', i);
      const session = page.waitForResponse(r =>
        r.url().endsWith('/api/auth/session'),
      );
      await go(path);
      await session;
      const scope =
        i === 2
          ? main
          : main
              .locator('div.relative')
              .filter({ has: page.getByRole('link', { name, exact: true }) })
              .filter({ has: button('Add to Cart') })
              .last();
      const add = scope
        .getByRole('button', { name: 'Add to Cart', exact: true })
        .first();
      await add.press('Enter');
      await page
        .getByRole('dialog')
        .getByText(name, { exact: true })
        .first()
        .waitFor();
      await page.keyboard.press('Escape');
    }
    await go('/cart');
    await main.getByText('3', { exact: true }).waitFor();
    await main.getByRole('button', { name: 'Decrease quantity' }).click();
    await main.getByText('2', { exact: true }).waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await main.getByText('2', { exact: true }).waitFor();
    await button('Proceed to Checkout').click();
    await page.locator('#login-email').waitFor();
    await page.keyboard.press('Escape');
    await main.getByText('2', { exact: true }).waitFor();
    assert.equal(
      (await ctx.request.post('/api/orders', { data: {} })).status(),
      401,
    );
    console.log(
      'home, list and detail → guest edit → reload + login cancellation; anonymous orders rejected',
    );
    await button('Proceed to Checkout').click();
    const first = await login('Guest First', true);
    const merge = button('Merge into my cart');
    await merge.waitFor();
    await prisma.product.update({
      where: { id: product.id },
      data: { price: 13 },
    });
    await merge.click();
    await page.getByText(/\$13.*× 2/).waitFor();
    assert.equal(
      (await prisma.cartItem.findFirstOrThrow({ where: { userId: first } }))
        .quantity,
      1,
    );
    await page.route('**/api/cart/sync', async r => {
      if (!r.request().postDataJSON().confirmation) return r.continue();
      const applied = await r.fetch();
      assert.equal((await applied.json()).state, 'merged');
      await r.abort('internetdisconnected');
    });
    await merge.click();
    await main.getByRole('button', { name: 'Retry' }).click();
    await main.getByText('3', { exact: true }).waitFor();
    assert.equal(
      (await prisma.cartItem.findFirstOrThrow({ where: { userId: first } }))
        .quantity,
      3,
    );
    console.log(
      'price change re-reviewed; merge response lost → retry 1+2=3 once',
    );
    await page
      .getByRole('button', { name: /Guest First/ })
      .first()
      .click();
    const logout = page.waitForResponse(
      r =>
        r.url().endsWith('/api/auth/signout') &&
        r.request().method() === 'POST',
    );
    await page.getByRole('menuitem', { name: 'Logout' }).click();
    assert.equal((await logout).ok(), true);
    await page.waitForURL(base + '/', { waitUntil: 'commit' });
    await button('Login').first().click();
    await login('Guest Second', false);
    await page
      .getByRole('button', { name: /Guest Second/ })
      .first()
      .waitFor();
    await go('/cart');
    await main
      .getByText('Your cart is empty', { exact: true })
      .first()
      .waitFor();
    console.log(
      'sign out + second account → no previous guest or customer lines',
    );
  } finally {
    await browser.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
