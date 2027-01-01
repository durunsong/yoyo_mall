const { openSearch } = require('./storefront-search.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_conversion_test');
assert.equal(process.env.YOYO_CONVERSION_TEST, '1');
const db = createPrisma();
const base = 'http://127.0.0.1:35033';
require('tsx/cjs');
require('./admin-session.cjs')(db, base, async ({ a, id, email, ctx }) => {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const create = countryCode =>
    db.marketConfig.create({
      data: {
        countryCode,
        countryName: countryCode,
        currency: 'USD',
        allowedCurrencies: ['USD', 'EUR'],
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: {
          create: { code: countryCode, name: countryCode, baseFee: 0 },
        },
      },
    });
  const us = await create('US');
  await create('CA');
  await db.product.update({
    where: { id },
    data: {
      name: 'Birch Shelf',
      variants: {
        create: {
          name: 'White',
          sku: 'WHITE',
          price: 50,
          inventory: { create: { quantity: 5 } },
          attributes: { create: { name: 'Color', value: 'White' } },
        },
      },
    },
  });
  const copy = { title: 'Birch', tag: 'Sale', description: 'Winter' };
  await db.coupon.create({
    data: {
      code: 'BIRCH',
      name: 'Birch',
      type: 'FIXED_AMOUNT',
      currency: 'USD',
      marketId: us.id,
      value: 2,
      minimumAmount: 0,
      startsAt: new Date(0),
      expiresAt: new Date(Date.now() + 86400000),
      promotion: { products: [id], 'en-US': copy, 'zh-CN': copy },
    },
  });
  const choose = country =>
    ctx.addCookies([
      { name: 'shopping-' + user.id, value: country + '.USD', url: base },
    ]);
  await choose('US');
  const go = path => a.goto(path, { waitUntil: 'domcontentloaded' });
  await go('/en-US/deals');
  await a.getByRole('button', { name: /Allow anonymous shopping/ }).click();
  await a.getByRole('button', { name: /Stop analytics/ }).waitFor();
  await a.locator('#offer-BIRCH a').first().click();
  await a.locator('#options').waitFor({ state: 'attached' });
  const search = async term => {
    await go('/products');
    const box = await openSearch(a);
    const done = a.waitForResponse(
      r =>
        r.url().endsWith('/api/shopping-events') &&
        r.request().postDataJSON()?.kind === 'search',
    );
    await box.fill(term);
    await box.press('Enter');
    assert.equal((await done).status(), 204);
  };
  await search('Birch');
  await a.locator('main a[href*="/products/"]').first().click();
  await a.getByRole('button', { name: /White/ }).first().click();
  const tracked = a.waitForResponse(
    r =>
      r.url().endsWith('/api/shopping-events') &&
      r.request().postDataJSON()?.kind === 'add',
    { timeout: 6000 },
  );
  const added = a.waitForResponse(
    r => r.url().endsWith('/api/cart') && r.request().method() === 'POST',
  );
  await a
    .getByRole('button', { name: 'Add to Cart', exact: true })
    .first()
    .click();
  assert.ok((await added).ok());
  assert.equal((await tracked).status(), 204);
  await ctx.request.post('/api/user/addresses', {
    data: {
      firstName: 'Test',
      lastName: 'Buyer',
      addressLine1: 'Street',
      phone: '2025550100',
      country: 'US',
      state: 'CA',
      city: 'Test',
      postalCode: '90210',
    },
  });
  await a.route('**/api/payments/stripe/create-intent', r =>
    r.fulfill({ status: 503, json: { success: false } }),
  );
  await go('/checkout');
  await a.locator('#savedAddress').waitFor();
  await a.locator('#email').fill(email);
  await a.getByRole('button', { name: 'Review total' }).click();
  const done = a.waitForResponse(
    r => r.url().endsWith('/api/orders') && r.status() === 201,
  );
  await a
    .getByRole('button', { name: 'Confirm and continue to payment' })
    .click();
  const { data: order } = await (await done).json();
  const orderId = order.id;
  const paymentIntentId = randomUUID();
  await db.payment.create({
    data: {
      orderId,
      provider: 'stripe',
      providerTransactionId: paymentIntentId,
      paymentMethod: 'CREDIT_CARD',
      amount: 50,
      currency: 'USD',
    },
  });
  const {
    reconcileStripePayment,
  } = require('../../src/lib/payments/apply-stripe-transition');
  const { settlement } = require('../../src/lib/server/funnel');
  for (const firstApplied of [true, false])
    assert.equal(
      (
        await reconcileStripePayment({
          paymentIntentId,
          eventType: 'payment_intent.succeeded',
          stripeStatus: 'succeeded',
          stripeCurrency: 'usd',
          receivedMinor: 5000,
          stripeAmountInMinorUnits: 5000,
        })
      ).firstApplied,
      firstApplied,
    );
  const refund = require('./offline-refund.cjs')(orderId, user.id);
  await refund(10);
  await settlement(orderId);
  await settlement(orderId);
  const item = await db.orderItem.findFirstOrThrow({ where: { orderId } });
  await db.orderReturn.create({
    data: {
      id: randomUUID(),
      itemId: item.id,
      kind: 'RETURN',
      quantity: 1,
      reason: 'fixture',
      locale: 'en-US',
      policy: ['a', 'b'],
      revision: 1,
    },
  });
  await choose('CA');
  await search('NoShelfMatch');
  await db.shippingZone.update({
    where: { code: 'CA' },
    data: { enabled: false },
  });
  const panel = a.getByTestId('conversion');
  const result = panel.getByTestId('conversion-results');
  const open = async path => {
    await go(path);
    await panel.locator('button').first().press('Enter');
    await result.waitFor();
  };
  await open('/admin/dashboard');
  await result.getByText(/NoShelfMatch/i).waitFor();
  await result.getByText(/WHITE/).first().waitFor();
  await result.locator(`a[href="/admin/orders/${orderId}"]`).last().waitFor();
  assert.ok(await result.locator('a[href="/admin/settings"]').count());
  const chooseFilter = (k, v) =>
    panel.locator(`select[name=${k}]`).selectOption(v);
  for (const [k, v] of Object.entries({
    locale: 'en-US',
    source: 'deals',
    campaign: 'BIRCH',
    market: 'US',
    device: 'desktop',
    currency: 'USD',
  }))
    await chooseFilter(k, v);
  await panel.locator('[name=productId]').fill(id);
  await panel.locator('button[type=submit]').click();
  await result.getByText(/活动：BIRCH/).waitFor();
  await result
    .getByText(/加购：1.*结算：1.*确认报价：1.*购买：1.*退款：1/)
    .waitFor();
  await result
    .getByText(/1\/1.*100/)
    .first()
    .waitFor();
  await result.getByText(/50.*10.*40.*1.*1/).waitFor();
  assert.doesNotMatch(await result.innerText(), /NoShelfMatch/i);
  const read = async q =>
    (
      await (
        await ctx.request.get('/api/admin/analytics?conversion=1&' + q)
      ).json()
    ).data;
  const report = await read('market=CA');
  assert.equal(report.zero, 1);
  assert.equal(report.ledger.length, 0);
  assert.ok(report.groups.every(g => g.completionRate === null));
  assert(!JSON.stringify(await db.shoppingEvent.findMany()).includes(email));
  await go('/products');
  await a.getByRole('button', { name: /Stop analytics/ }).click();
  await a.getByRole('button', { name: /Allow anonymous shopping/ }).waitFor();
  await settlement(orderId);
  assert.equal(await db.shoppingEvent.count(), 0);
  const erased = await read('source=UNKNOWN');
  assert.equal(erased.ledger[0].received, 5000);
  assert.equal(erased.ledger[0].refunded, 1000);
  assert.equal(erased.searches, 0);
  await a.setViewportSize({ width: 390, height: 844 });
  await ctx.addCookies([
    { name: 'locale-' + user.id, value: 'zh-CN', url: base },
  ]);
  await open('/admin/analytics');
  await result.getByText(/—/).waitFor();
  console.log(
    'Deals → search, white, cart, checkout, sale, refund; CA miss, live exceptions, consent erased, original 50 - 10 unchanged',
  );
}).finally(async () => {
  await db.$disconnect();
  await require('../../src/lib/prisma').prisma.$disconnect();
});
