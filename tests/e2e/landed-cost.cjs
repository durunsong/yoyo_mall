const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_landed_test');
assert.equal(process.env.YOYO_LANDED_TEST, '1');
const db = createPrisma();
const base = 'http://127.0.0.1:35030';
require('tsx/cjs');
require('./admin-session.cjs')(db, base, async ({ a, id, ctx, email }) => {
  const market = await db.marketConfig.create({
    data: {
      countryCode: 'US',
      countryName: 'US',
      currency: 'USD',
      allowedCurrencies: ['USD', 'EUR'],
      shippingZones: { create: { name: 'Priority', code: 'US', baseFee: 0 } },
    },
  });
  await db.marketPrice.create({
    data: {
      marketId: market.id,
      currency: 'EUR',
      unit: 'product:' + id,
      price: 40,
      enabled: true,
      revision: 1,
      operator: 'fixture',
    },
  });
  await db.coupon.create({
    data: { name: 'TEST', code: 'TEST', type: 'FIXED_AMOUNT', value: 7 },
  });
  const api = '/api/admin/landed-cost';
  const box = a.getByRole('region', { name: '到手价政策' });
  const lane = a.getByRole('region', { name: '国际配送' });
  await a.goto('/admin/settings');
  const sample = async (q, currency = 'USD', coupon = 'TEST') => {
    await lane.locator('[name=quantity]').fill(String(q));
    await lane.locator('[name=couponCode]').fill(coupon);
    await lane.locator('[name=feeCurrency]').selectOption(currency);
    await lane.locator('[name=postalCode]').fill('90210');
    const r = a.waitForResponse(r => r.url() === base + '/api/orders/estimate');
    await lane.locator('#simulate-lane').click();
    return (await r).json();
  };
  assert.equal((await sample(1)).error, 'ESTIMATE_UNAVAILABLE');
  const terms = {
    taxRate: '0',
    dutyRate: '0',
    insuranceRate: '0',
    dutyThreshold: '0',
    quoteTtlSeconds: '300',
    source: 'fixture-1',
  };
  const draft = async values => {
    for (const [k, v] of Object.entries({ ...terms, ...values }))
      await box.locator(`[name=${k}]`).fill(v);
    await box.getByText('保存政策草稿').click();
    await box.getByText('核准上述已保存版本').waitFor();
  };
  const approve = async n => {
    await box.getByText('核准上述已保存版本').click();
    await box.getByText(new RegExp('生效版本 ' + n + ' ')).waitFor();
  };
  await draft({});
  assert.equal((await sample(1)).error, 'ESTIMATE_UNAVAILABLE');
  await approve(1);
  assert.equal((await sample(1)).estimate.total, 43);
  assert.equal((await sample(1, 'EUR', '')).estimate.total, 40);
  const policy = {
    taxRate: '0.08',
    dutyRate: '0.05',
    insuranceRate: '0.01',
    dutyThreshold: '100',
    source: 'fixture-2',
  };
  await draft(policy);
  await approve(2);
  for (const [q, tax, duty, insurance, total] of [
    [1, 4, 0, 0.5, 47.5],
    [2, 8, 0, 1, 102],
    [3, 12, 7.5, 1.5, 164],
  ]) {
    const { estimate: e } = await sample(q);
    assert.deepEqual(
      [e.tax, e.duty, e.insurance, e.total, e.discount],
      [tax, duty, insurance, total, 7],
    );
  }
  assert.equal((await sample(1, 'EUR', '')).reason, 'INVALID_CURRENCY');
  assert.equal(
    (
      await ctx.request.put(api, {
        data: { action: 'approve', policyEdit: 1, id: market.id },
      })
    ).status(),
    409,
  );
  for (const patch of [
    { source: '' },
    { taxRate: '0.00001' },
    { dutyThreshold: '0.001' },
  ])
    assert.equal(
      (
        await ctx.request.put(api, {
          data: {
            action: 'draft',
            id: market.id,
            policyEdit: 4,
            terms: { ...terms, quoteTtlSeconds: 300, ...patch },
          },
        })
      ).status(),
      400,
    );
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const address = {
    firstName: 'Test',
    lastName: 'Buyer',
    addressLine1: 'Street',
    phone: '2025550100',
    country: 'US',
    state: 'CA',
    city: 'Test',
    postalCode: '90210',
  };
  assert.ok(
    (await ctx.request.post('/api/user/addresses', { data: address })).ok(),
  );
  assert.ok(
    (
      await ctx.request.post('/api/cart', {
        data: { productId: id, quantity: 2 },
      })
    ).ok(),
  );
  const p = await ctx.newPage();
  await p.goto('/checkout');
  await p.locator('#savedAddress').waitFor();
  await p.locator('#email').fill(email);
  await p.locator('#checkoutCoupon').fill('TEST');
  const click = async name => {
    const read = p.waitForResponse(
      r => r.url() === base + '/api/orders' && r.request().method() === 'POST',
    );
    await p.getByRole('button', { name }).click();
    return (await read).json();
  };
  const confirm = 'Confirm and continue to payment';
  const first = (await click('Review total')).quote;
  assert.equal(first.total, 102);
  await p.getByTestId('cost-policy').filter({ hasText: 'USD v2' }).waitFor();
  await db.checkoutQuote.update({
    where: { id: first.id },
    data: { expiresAt: new Date(0) },
  });
  assert.equal((await click(confirm)).error, 'QUOTE_CHANGED');
  await draft({ ...policy, source: 'fixture-3' });
  await approve(3);
  const changed = await click(confirm);
  assert.equal(changed.error, 'QUOTE_CHANGED');
  assert.equal(changed.quote.policy.revision, 3);
  assert.equal(await db.order.count(), 0);
  assert.equal(
    (await db.inventory.findUniqueOrThrow({ where: { productId: id } }))
      .reservedQuantity,
    1,
  );
  await p.route('**/api/payments/stripe/create-intent', r =>
    r.fulfill({ status: 503, json: { success: false } }),
  );
  const { data: order } = await click(confirm);
  assert.equal(Number(order.totalAmount), 102);
  await draft({});
  await approve(4);
  await p.goto('/account/orders/' + order.id);
  await p.getByTestId('cost-policy').filter({ hasText: 'USD v3' }).waitFor();
  const paymentIntentId = randomUUID();
  await db.payment.create({
    data: {
      orderId: order.id,
      provider: 'stripe',
      providerTransactionId: paymentIntentId,
      paymentMethod: 'CREDIT_CARD',
      amount: order.totalAmount,
      currency: 'USD',
    },
  });
  const {
    reconcileStripePayment,
  } = require('../../src/lib/payments/apply-stripe-transition');
  for (const firstApplied of [true, false])
    assert.equal(
      (
        await reconcileStripePayment({
          paymentIntentId,
          eventType: 'payment_intent.succeeded',
          stripeStatus: 'succeeded',
          stripeCurrency: 'usd',
          receivedMinor: 10200,
          stripeAmountInMinorUnits: 10200,
        })
      ).firstApplied,
      firstApplied,
    );
  const refund = require('./offline-refund.cjs')(order.id, user.id);
  assert.equal((await refund()).refundedAmount, 10200);
  assert.equal(
    await db.serviceRelease.count({
      where: { slug: 'shipping', publishedVersion: 0 },
    }),
    2,
  );
  console.log(
    'Policy missing/draft/zero; EUR40, threshold 47.5/102/164, version 2→3→4, replay + refund cap 10200',
  );
}).finally(async () => {
  await db.$disconnect();
  await require('../../src/lib/prisma').prisma.$disconnect();
});
