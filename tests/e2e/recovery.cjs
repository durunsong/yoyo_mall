const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_recovery_test');
assert.equal(process.env.YOYO_RECOVERY_TEST, '1');
const prisma = createPrisma();
async function seed() {
  const key = randomUUID();
  const product = await prisma.product.create({
    data: {
      name: 'A',
      price: 50,
      weight: 0.1,
      sku: key,
      slug: key,
      status: 'PUBLISHED',
      category: { create: { name: key, slug: key } },
      inventory: { create: { quantity: 6, reservedQuantity: 1 } },
    },
  });
  return product.id;
}
const base = 'http://127.0.0.1:35022';
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ baseURL: base, locale: 'en-US' });
  ctx.setDefaultTimeout(8000);
  const localOnly = r => {
    const u = new URL(r.request().url());
    return u.origin === base && !u.pathname.startsWith('/_next/image')
      ? r.continue()
      : r.abort();
  };
  await ctx.route('**/*', localOnly);
  const id = await seed();
  const a = await ctx.newPage();
  const product = '/products/' + id;
  async function login(page, context, admin = false) {
    const email = `${randomUUID()}@example.invalid`;
    const password = randomUUID();
    const registration = await context.request.post('/api/auth/register', {
      data: { email, name: 'Shipping Test', password },
    });
    assert.equal(registration.status(), 201);
    if (admin)
      await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
    await page.goto(product, { waitUntil: 'domcontentloaded' });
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
    await Promise.all([reload, loaded]);
    await page.waitForLoadState('domcontentloaded');
    return { email, password };
  }
  try {
    const { email, password } = await login(a, ctx);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const go = path => a.goto(path, { waitUntil: 'domcontentloaded' });
    const main = a.locator('main');
    const key = randomUUID();
    const order = await prisma.order.create({
      data: {
        userId: user.id,
        orderNumber: key,
        subtotal: 20,
        totalAmount: 20,
        shippingAddressSnapshot: {
          firstName: 'Test',
          lastName: 'Shop',
          addressLine1: 'Frozen Road',
          country: 'US',
        },
        items: {
          create: {
            productId: id,
            productSnapshot: { name: 'Frozen A' },
            unitPrice: 20,
            totalPrice: 20,
            quantity: 1,
          },
        },
        payments: {
          create: {
            provider: 'stripe',
            providerTransactionId: key,
            paymentMethod: 'CREDIT_CARD',
            currency: 'USD',
            amount: 20,
            status: 'PROCESSING',
          },
        },
      },
      include: { payments: true },
    });
    const bId = await seed();
    const added = await prisma.cartItem.create({
      data: { userId: user.id, productId: bId, quantity: 2 },
    });
    await require('./offline-sdk.cjs')(a);
    const url = '/checkout/success?orderId=' + order.id;
    await go(url + '&redirect_status=succeeded');
    await main.getByText('Checking payment status').waitFor();
    assert.equal((await main.innerText()).includes(key), false);
    await a.waitForURL(base + url);
    assert.equal(a.url().includes('redirect_status'), false);
    await go('/account/orders');
    await main.locator('a[href="' + url + '"]').waitFor();
    assert.equal(await main.locator('a[href^="/checkout?"]').count(), 0);
    await prisma.payment.update({
      where: { id: order.payments[0].id },
      data: { status: 'PENDING' },
    });
    await go('/account/orders');
    await main
      .locator('a[href="/checkout?orderId=' + order.id + '"]')
      .press('Enter');
    await main.getByText('Frozen A').waitFor();
    await main.getByText('Frozen Road').waitFor();
    assert.ok((await main.innerText()).includes('$20.00'));
    await a.route('**/api/payments/stripe/create-intent', r => {
      assert.deepEqual(r.request().postDataJSON(), {
        orderId: order.id,
        resume: true,
      });
      return r.fulfill({
        json: {
          success: true,
          data: { clientSecret: 'pi_test_secret_fixture' },
        },
      });
    });
    await a.reload({ waitUntil: 'domcontentloaded' });
    await main.getByRole('button', { name: 'Pay original order' }).click();
    const pay = main.getByRole('button', { name: 'Pay $20.00' });
    await pay.click();
    await a.getByText('Fixture decline').first().waitFor();
    await require('./offline-sdk.cjs').checkKey(a);
    assert.equal(await a.evaluate(() => window.returnPath), base + url);
    await pay.press('Enter');
    await main.getByText('Checking payment status').waitFor();
    assert.equal(new URL(a.url()).searchParams.get('orderId'), order.id);
    await prisma.$transaction([
      prisma.payment.update({
        where: { id: order.payments[0].id },
        data: { status: 'COMPLETED', receivedMinor: 2000, paidAt: new Date() },
      }),
      prisma.order.update({
        where: { id: order.id },
        data: { status: 'CONFIRMED' },
      }),
    ]);
    await main.getByText(key, { exact: false }).waitFor();
    assert.equal(
      (await prisma.cartItem.findUniqueOrThrow({ where: { id: added.id } }))
        .quantity,
      2,
    );
    const canceled = await prisma.order.create({
      data: {
        userId: user.id,
        orderNumber: randomUUID(),
        subtotal: 20,
        totalAmount: 20,
        status: 'CANCELLED',
      },
    });
    await go('/checkout/success?orderId=' + canceled.id);
    await main.getByText('Order cancelled').waitFor();
    assert.equal(
      (await prisma.cartItem.findUniqueOrThrow({ where: { id: added.id } }))
        .quantity,
      2,
    );
    // Paying an existing order above needs no active market. New checkout does.
    await prisma.marketConfig.create({ data: {
      countryCode: 'US', countryName: 'Test', currency: 'USD',
      taxRate: 0, dutyRate: 0, insuranceRate: 0, quoteTtlSeconds: 300,
      shippingZones: { create: { code: randomUUID(), name: 'Test', baseFee: 0 } },
    } });
    for (const lang of ['en-US', 'zh-CN']) {
      await a.setViewportSize({ width: 390, height: 844 });
      await go('/' + lang);
      await go('/checkout');
      const input = main.locator('input:not([type="hidden"])').first();
      await input.focus();
      await a.setViewportSize({ width: 390, height: 450 });
      await input.scrollIntoViewIfNeeded();
      assert.ok(
        await input.evaluate(el => {
          const r = el.getBoundingClientRect();
          return (
            el === document.activeElement &&
            document.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2,
            ) === el
          );
        }),
      );
    }
    await go('/en-US');
    await go(url);
    await main.getByText(key, { exact: false }).waitFor();
    await prisma.cartItem.delete({ where: { id: added.id } });
    await a.reload({ waitUntil: 'domcontentloaded' });
    await main.getByText(key, { exact: false }).waitFor();
    await go('/checkout/success');
    await main.getByText('Order unavailable').waitFor();
    await a.setViewportSize({ width: 390, height: 540 });
    await go('/zh-CN');
    await a.route('**/api/payments/stripe/result', r => r.abort(), {
      times: 1,
    });
    await go(url);
    await main.getByText('暂时无法核对付款，请勿重复支付。').waitFor();
    await main.getByRole('button', { name: '重新查询' }).press('Enter');
    await main.getByText(key, { exact: false }).waitFor();
    await ctx.clearCookies();
    await go(url);
    await main.getByRole('button', { name: /Sign in|重新登录/ }).waitFor();
    assert.ok(!(await main.innerText()).includes(key));
    await main.getByRole('button', { name: /Sign in|重新登录/ }).click();
    await a.locator('#login-email').fill(email);
    await a.locator('#login-password').fill(password);
    await a.locator('form:has(#login-email) button[type=submit]').click();
    await main.getByText(key, { exact: false }).waitFor();
    assert.equal(new URL(a.url()).searchParams.get('orderId'), order.id);
    console.log(
      'forged success ignored, frozen resume → simulated SDK → late settlement, B preserved, empty refresh, missing ID, mobile retry, expired session',
    );
  } finally {
    await b.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
