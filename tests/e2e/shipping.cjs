const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_address_test');
assert.equal(process.env.YOYO_ADDRESS_TEST, '1');
const prisma = createPrisma();
async function seed() {
  const key = randomUUID();
  const product = await prisma.product.create({
    data: {
      name: 'A',
      price: 50, weight: 0.1,
      sku: key,
      slug: key,
      status: 'PUBLISHED',
      category: { create: { name: key, slug: key } },
      inventory: { create: { quantity: 6, reservedQuantity: 1 } },
    },
  });
  return product.id;
}
const base = 'http://127.0.0.1:35004';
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
  await prisma.marketConfig.upsert({
    where: { countryCode: 'US' },
    update: {},
    create: {
      countryCode: 'US',
      countryName: 'Test',
      currency: 'USD',
      taxRate: 0.08, dutyRate: 0.05, dutyThreshold: 0, insuranceRate: 0.01, quoteTtlSeconds: 300,
      shippingZones: { create: { code: randomUUID(), name: 'Local test', baseFee: 4, freeShippingThreshold: 100, maxWeight: 0.2 } },
    },
  });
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
  }
  try {
    await login(a, ctx);
    const address = {
      firstName: 'Test',
      lastName: 'Shop',
      addressLine1: 'Test Street',
      country: 'US',
      state: 'CA',
      city: 'Test',
      postalCode: '90210',
      phone: '2025550100',
    };
    const create = async addressLine2 => {
      const r = await ctx.request.post('/api/user/addresses', {
        data: { ...address, addressLine2 },
      });
      assert.equal(r.ok(), true);
      return (await r.json()).data.id;
    };
    const first = await create('Suite A');
    const second = await create('Suite B');
    const intents = [];
    await a.route('**/api/payments/stripe/create-intent', r => {
      intents.push(r.request().postDataJSON().orderId);
      return r.fulfill({
        status: 503,
        json: { success: false, message: 'Test service offline' },
      });
    });
    const estimate = a.getByRole('combobox', { name: /Estimate only/ });
    await estimate.selectOption('US');
    await a.getByText('Local test', { exact: true }).waitFor();
    const added = a.waitForResponse(r => r.url() === base + '/api/cart' && r.request().method() === 'POST');
    await a.getByRole('button', { name: 'Add to Cart', exact: true }).first().click();
    assert.equal((await added).ok(), true);
    await a.goto('/cart', { waitUntil: 'domcontentloaded' });
    const changed = a.waitForResponse(r => r.request().method() === 'PUT' && r.url().includes('/api/cart/'));
    await a.locator('main').getByRole('button', { name: 'Increase quantity' }).click();
    assert.equal((await changed).ok(), true);
    await estimate.selectOption('US');
    await a.getByText(/\$114/).first().waitFor();
    const minimum = randomUUID().toUpperCase();
    await prisma.coupon.create({ data: { code: minimum, name: minimum, type: 'FIXED_AMOUNT', minimumAmount: 75, value: 7 } });
    await a.getByPlaceholder('Enter coupon code').fill(minimum);
    await a.getByRole('button', { name: 'Apply', exact: true }).click();
    await a.getByText(/\$107/).first().waitFor();
    const cart = a.locator('main');
    await cart.getByRole('button', { name: 'Decrease quantity' }).click();
    await cart.getByText('This cart no longer meets the coupon minimum.').first().waitFor();
    assert.equal(await cart.getByText(/-\$7/).count(), 0);
    await cart.getByRole('button', { name: 'Increase quantity' }).click();
    await cart.getByText(/\$107/).first().waitFor();
    await cart.getByRole('button', { name: 'Remove coupon' }).click();
    await cart.getByText(/\$114/).first().waitFor();
    console.log('cart threshold coupon 114 → 107 → ineligible → 107 → 114');
    await a
      .locator('main')
      .getByRole('button', { name: 'Proceed to Checkout' })
      .click();
    await a.waitForURL('**/checkout');
    const saved = a.locator('#savedAddress');
    await saved.waitFor();
    assert.equal(await saved.inputValue(), first);
    await saved.selectOption(second);
    await a.locator('#addressLine2').fill('Suite C');
    assert.equal(await saved.inputValue(), '');
    await a.locator('#phone').fill('abc');
    const proceed = a.getByRole('button', { name: 'Review total' });
    await proceed.click();
    await a.locator('#phone[aria-invalid="true"]:focus').waitFor();
    assert.equal(await a.locator('#addressLine2').inputValue(), 'Suite C');
    await a.locator('#phone').fill('2025550101');
    await a.locator('#email').fill('notify@example.invalid');
    const confirm = a.getByRole('button', { name: 'Confirm and continue to payment' });
    const code = randomUUID().toUpperCase();
    await prisma.coupon.create({ data: { code, name: code, type: 'FIXED_AMOUNT', value: 5 } });
    await a.locator('#checkoutCoupon').fill(code);
    await proceed.click();
    await confirm.waitFor();
    await a.getByText(/\$109/).first().waitFor();
    const quotes = await prisma.checkoutQuote.count();
    for (const [name, item, locale] of [['Change language', /中文/, 'zh-CN'], ['切换语言', /English/, 'en-US']]) {
      await a.getByRole('button', { name, exact: true }).press('Enter');
      await a.getByRole('menuitem', { name: item }).press('Enter');
      await a.locator(`html[lang="${locale}"]`).waitFor();
      assert.equal(await a.locator('#addressLine2').inputValue(), 'Suite C');
      assert.equal(await a.locator('#checkoutCoupon').inputValue(), code);
      await a.getByText(/\$109/).first().waitFor();
      assert.equal(await prisma.checkoutQuote.count(), quotes);
    }
    console.log('Language only: quote count, Suite C, coupon and USD 109 unchanged');
    await a.locator('#checkoutCoupon').fill('');
    await proceed.click();
    await confirm.waitFor();
    await a.getByText(/\$114/).first().waitFor();
    await prisma.checkoutQuote.updateMany({ where: { userId: (await prisma.address.findUniqueOrThrow({ where: { id: first } })).userId }, data: { expiresAt: new Date(0) } });
    const expired = a.waitForResponse(r => r.url() === base + '/api/orders' && r.request().method() === 'POST');
    await confirm.click();
    assert.equal((await (await expired).json()).error, 'QUOTE_CHANGED');
    await a.getByText(/Quote changed or expired.*114/).waitFor();
    assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { productId: id } })).reservedQuantity, 1);
    // Drop the response *after* commit; the next click must reuse the confirmed quote.
    let committed;
    await a.route('**/api/orders', async route => {
      const first = await route.fetch();
      assert.equal(first.status(), 201);
      committed = (await first.json()).data.id;
      await route.abort();
    }, { times: 1 });
    const lost = a.waitForEvent('requestfailed', r => r.url() === base + '/api/orders');
    await confirm.click();
    await lost;
    const created = a.waitForResponse(
      r => r.url() === base + '/api/orders' && r.request().method() === 'POST',
    );
    await confirm.click();
    const response = await created;
    assert.equal(response.status(), 200);
    const orderId = (await response.json()).data.id;
    assert.equal(orderId, committed);
    console.log('lost order response → retry recovered original order');
    assert.equal(Number((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).totalAmount), 114);
    console.log('detail → cart quantity → coupon 109 → no coupon 114 → expiry → reconfirm 114 OK');
    const resume = a.getByRole('button', { name: 'Pay original order' });
    await resume.waitFor();
    assert.equal(
      (await prisma.address.findUniqueOrThrow({ where: { id: first } }))
        .isDefault,
      true,
    );
    assert.equal(
      (
        await ctx.request.patch('/api/user/addresses/' + second, {
          data: { addressLine2: 'New room' },
        })
      ).ok(),
      true,
    );
    assert.equal(
      (await ctx.request.delete('/api/user/addresses/' + second)).ok(),
      true,
    );
    const verify = async page => {
      for (const text of ['Suite C', '2025550101', 'notify@example.invalid'])
        await page.getByText(text, { exact: false }).first().waitFor();
    };
    await a.goto('/account/orders/' + orderId, {
      waitUntil: 'domcontentloaded',
    });
    await verify(a);
    console.log(
      'real checkout, field focus, unchanged default, address mutation + customer detail OK',
    );
    await a.goto('/checkout?orderId=' + orderId, {
      waitUntil: 'domcontentloaded',
    });
    await verify(a);
    assert.equal(await a.locator('#phone').count(), 0);
    const retry = a.waitForResponse(r =>
      r.url().endsWith('/api/payments/stripe/create-intent'),
    );
    await resume.click();
    await retry;
    assert.deepEqual(intents, [orderId, orderId]);
    await a.getByRole('button', { name: 'Review a new order in cart' }).click();
    await a.waitForURL('**/cart');
    const orders = (await ctx.request.get('/api/orders')).json();
    assert.equal((await orders).data.length, 1);
    console.log(
      'simulated intent outage, same order twice, reconfirm returns to cart OK',
    );
    await a
      .locator('main')
      .getByRole('button', { name: 'Proceed to Checkout' })
      .click();
    await saved.waitFor();
    assert.equal(await saved.inputValue(), first);
    await proceed.click();
    await confirm.waitFor();
    const fresh = a.waitForResponse(
      r => r.url() === base + '/api/orders' && r.request().method() === 'POST',
    );
    await confirm.click();
    const newOrder = await fresh;
    assert.equal(newOrder.status(), 201);
    assert.notEqual((await newOrder.json()).data.id, orderId);
    console.log(
      'separate confirmation produces another order without overwriting the original',
    );
    const staff = await b.newContext({ baseURL: base, locale: 'en-US' });
    staff.setDefaultTimeout(10000);
    await staff.route('**/*', localOnly);
    const pick = await staff.newPage();
    await login(pick, staff, true);
    await pick.goto('/admin/orders/' + orderId, {
      waitUntil: 'domcontentloaded',
    });
    await verify(pick);
    console.log('admin login and picking detail OK');
    await require('./sales-markets.cjs')(prisma, pick, a, orderId, id);
  } finally {
    await b.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
