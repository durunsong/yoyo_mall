const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_guest_test');
assert.equal(process.env.YOYO_GUEST_TEST, '1');
const prisma = createPrisma();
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
      const hydrated = page.waitForResponse(r =>
        r.url().includes('/api/announcements?'),
      );
      await go(path);
      await hydrated;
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
      const flyer = page.locator('[data-fly-to-cart]');
      await flyer.waitFor({ state: 'attached' });
      await page
        .locator('#header-cart-count')
        .filter({ hasText: String(i + 1) })
        .waitFor();
      const cart = page.locator('#header-cart-target');
      if (i === 0) {
        await flyer.waitFor({ state: 'detached' });
        const toast = await page.locator('[data-sonner-toast]').first().boundingBox();
        const icon = await cart.boundingBox();
        assert(toast.y > icon.y + icon.height, 'Shopping feedback covers the cart');
      }
      await cart.click();
      await page
        .getByRole('dialog')
        .getByText(name, { exact: true })
        .first()
        .waitFor();
      await page.keyboard.press('Escape');
    }
    await go('/cart');
    await main.locator('[role=spinbutton][aria-valuenow="3"]:enabled').waitFor();
    const quantity = main.getByRole('spinbutton');
    const focusStyle = () => quantity.evaluate(input => ({
      outline: getComputedStyle(input).outlineStyle,
      border: getComputedStyle(input.parentElement).borderColor,
    }));
    const idle = await focusStyle();
    await quantity.click();
    const focused = await focusStyle();
    assert.equal(focused.outline, 'none', 'Quantity must not draw a second outline');
    assert.notEqual(focused.border, idle.border, 'Keep the group focus indicator');
    await quantity.press('Tab');
    const increase = main.getByRole('button', { name: 'Increase quantity' });
    assert.ok(await increase.evaluate(button => {
      const style = getComputedStyle(button);
      const width = parseFloat(style.outlineWidth);
      return button.matches(':focus-visible') && style.outlineStyle !== 'none' &&
        width > 0 && parseFloat(style.outlineOffset) <= -width;
    }), 'Keyboard focus should stay inside the quantity button');
    await quantity.fill('4');
    await quantity.blur();
    await main.locator('[role=spinbutton][aria-valuenow="4"]:enabled').waitFor();
    await quantity.fill('3');
    await main.getByRole('button', { name: 'Decrease quantity' }).click();
    await main.locator('[role=spinbutton][aria-valuenow="2"]:enabled').waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await main.locator('[role=spinbutton][aria-valuenow="2"]:enabled').waitFor();
    await button('Proceed to Checkout').click();
    await page.locator('#login-email').waitFor();
    await page.keyboard.press('Escape');
    await main.locator('[role=spinbutton][aria-valuenow="2"]:enabled').waitFor();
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
    await main.locator('[role=spinbutton][aria-valuenow="3"]:enabled').waitFor();
    assert.equal(
      (await prisma.cartItem.findFirstOrThrow({ where: { userId: first } }))
        .quantity,
      3,
    );
    console.log(
      'price change re-reviewed; merge response lost → retry 1+2=3 once',
    );
    const preference = async data =>
      ctx.request.patch('/api/user/profile', { data });
    assert.equal(
      (await preference({ notificationLocale: 'xx' })).status(),
      400,
    );
    assert.equal(
      (
        await preference({ notificationLocale: 'zh-CN', userId: 'other' })
      ).status(),
      400,
    );
    assert.equal(
      (await preference({ notificationLocale: 'zh-CN' })).status(),
      200,
    );
    const locale = async () =>
      (await (await ctx.request.get('/api/user/profile')).json()).profile
        .notificationLocale;
    assert.equal(await locale(), 'zh-CN');
    await prisma.wishlistItem.create({
      data: { userId: first, productId: product.id },
    });
    await prisma.catalogTranslation.create({
      data: {
        resource: 'product:' + product.id,
        field: 'name',
        locale: 'zh-CN',
        published: true,
        sourceVersion: 'fixture',
        text: '心愿单商品',
      },
    });
    await go('/account/wishlist');
    await main.getByText(name, { exact: true }).first().waitFor();
    await button('Change language').first().press('Enter');
    await page.getByRole('menuitem', { name: /中文/ }).press('Enter');
    await main.getByText('心愿单商品', { exact: true }).first().waitFor();
    await button('切换语言').first().press('Enter');
    await page.getByRole('menuitem', { name: /English/ }).press('Enter');
    await main.getByText(name, { exact: true }).first().waitFor();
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
    await page.waitForURL(base + '/en-US');
    assert.equal(
      (await preference({ notificationLocale: null })).status(),
      401,
    );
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
    assert.equal(await locale(), null);
    assert.deepEqual(
      (await (await ctx.request.get('/api/wishlist')).json()).data,
      [],
    );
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
