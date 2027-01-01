const assert = require('node:assert/strict');
const { createPrisma } = require('../../prisma/client.cjs');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_lanes_test');
assert.equal(process.env.YOYO_LANES_TEST, '1');
const db = createPrisma();
const base = 'http://127.0.0.1:35029';
require('./admin-session.cjs')(db, base, async ({ a, id, ctx }) => {
  const market = await db.marketConfig.create({
    data: {
      countryCode: 'US',
      countryName: 'United States',
      currency: 'USD',
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 300,
      requiresPostalCode: false,
    },
  });
  await db.marketConfig.create({
    data: {
      countryCode: 'CA',
      countryName: 'Canada',
      currency: 'USD',
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 300,
      shippingZones: { create: { code: 'CA', name: 'Canada', baseFee: 22 } },
    },
  });
  const api = '/api/admin/shipping-lanes';
  const box = a.getByRole('region', { name: '国际配送' });
  const field = k => box.locator(`[name="${k}"]`);
  const choice = box.getByLabel('配送线路');
  await a.goto('/admin/settings');
  await box.getByLabel('目的市场').selectOption(market.id);
  const save = async () => {
    const read = a.waitForResponse(
      r => r.url() === base + api && r.request().method() === 'GET',
    );
    const write = a.waitForResponse(
      r => r.url() === base + api && r.request().method() === 'PUT',
    );
    await box.getByText('保存线路').click();
    const reply = await write;
    assert.equal(reply.status(), 200, await reply.text());
    await read;
    await box.getByText(/已保存，配送/).waitFor();
    return (await reply.json()).id;
  };
  const create = async (code, baseFee, maxWeight) => {
    await choice.selectOption('');
    for (const [k, v] of Object.entries({
      code,
      name: code + ' delivery',
      baseFee,
      maxWeight,
      deliveryMinDays: '2',
      deliveryMaxDays: '4',
      perKgFee: '10',
      fuelSurcharge: '2',
      carrierCodes: 'LOCAL',
      freeShippingThreshold: code === 'LIGHT' ? '100' : '200',
    }))
      await field(k).fill(v);
    await field('postalRequired').check();
    return save();
  };
  const light = await create('LIGHT', '4', '0.20');
  const heavy = await create('HEAVY', '9', '0.40');
  const trial = async (q, postal = '90210') => {
    await field('quantity').fill(String(q));
    await field('postalCode').fill(postal);
    const r = a.waitForResponse(r => r.url() === base + '/api/orders/estimate');
    await box.getByText('试算已发布运费').click();
    return (await r).json();
  };
  assert.equal((await trial(1, '')).reason, 'POSTAL_REQUIRED');
  for (const [q, code, amount] of [
    [1, 'LIGHT', 7],
    [2, 'LIGHT', 0],
    [3, 'HEAVY', 14],
    [4, 'HEAVY', 0],
  ]) {
    const { estimate } = await trial(q);
    assert.equal(estimate.lane.code, code);
    assert.equal(estimate.shipping, amount);
  }
  assert.equal((await trial(5)).reason, 'OVERWEIGHT');
  const estimate = async extra =>
    (
      await ctx.request.post('/api/orders/estimate', {
        data: {
          country: 'US',
          currency: 'USD',
          items: [{ productId: id, quantity: 1 }],
          postalCode: '90210',
          ...extra,
        },
      })
    ).json();
  assert.equal((await estimate({ country: 'XX' })).reason, 'NO_LANE');
  assert.equal(
    (await estimate({ currency: 'EUR' })).reason,
    'INVALID_CURRENCY',
  );
  const product = await db.product.findUniqueOrThrow({ where: { id } });
  await db.product.update({ where: { id }, data: { weight: null } });
  assert.equal((await trial(1)).reason, 'WEIGHT_REQUIRED');
  await db.product.update({ where: { id }, data: { weight: 0.3 } });
  assert.equal((await trial(1)).estimate.shipping, 14);
  await db.product.update({ where: { id }, data: { weight: 0.1 } });
  await db.shippingZone.updateMany({
    where: { marketId: market.id },
    data: { restrictedCategories: [product.categoryId] },
  });
  assert.equal((await trial(1)).reason, 'RESTRICTED');
  await db.shippingZone.updateMany({
    where: { marketId: market.id },
    data: { restrictedCategories: [] },
  });
  const p = await ctx.newPage();
  await p.goto('/shipping');
  assert.equal(
    await db.serviceRelease.count({
      where: { slug: 'shipping', publishedVersion: 0 },
    }),
    2,
  );
  assert.doesNotMatch(
    await p.locator('main').innerText(),
    /6%|0 standard shipping/,
  );
  const address = {
    firstName: 'Test',
    lastName: 'Buyer',
    country: 'US',
    addressLine1: 'Street',
    city: 'Test',
    state: 'CA',
    postalCode: '90210',
    phone: '2025550100',
  };
  assert.ok(
    (await ctx.request.post('/api/user/addresses', { data: address })).ok(),
  );
  await p.goto('/products/' + id);
  const added = p.waitForResponse(
    r => r.url() === base + '/api/cart' && r.request().method() === 'POST',
  );
  await p
    .getByRole('button', { name: 'Add to Cart', exact: true })
    .first()
    .click();
  assert.ok((await added).ok());
  await p.goto('/checkout');
  await p.locator('#savedAddress').waitFor();
  await p.locator('#country').selectOption('CA');
  await p.locator('#email').fill('buyer@example.invalid');
  const click = async name => {
    const r = p.waitForResponse(
      r => r.url() === base + '/api/orders' && r.request().method() === 'POST',
    );
    await p.getByRole('button', { name }).click();
    return (await r).json();
  };
  assert.equal((await click('Review total')).quote.shipping, 22);
  await p.locator('#country').selectOption('US');
  await p.locator('#postalCode').fill('');
  assert.equal((await click('Review total')).field, 'postalCode');
  await p.locator('#postalCode').fill('90210');
  assert.equal((await click('Review total')).quote.shipping, 7);
  await p
    .getByTestId('lane-cost')
    .getByText(/Base.*4.*1.*2/)
    .waitFor();
  await choice.selectOption(light);
  await field('enabled').uncheck();
  await save();
  const confirm = 'Confirm and continue to payment';
  const revised = await click(confirm);
  assert.equal(revised.error, 'QUOTE_CHANGED');
  assert.equal(revised.quote.shipping, 12);
  assert.equal(await db.order.count(), 0);
  await p.route('**/api/payments/stripe/create-intent', r =>
    r.fulfill({ status: 503, json: { success: false } }),
  );
  const order = (await click(confirm)).data;
  await choice.selectOption(heavy);
  await field('baseFee').fill('20');
  await save();
  assert.equal((await estimate({})).estimate.shipping, 23);
  await p.goto('/account/orders/' + order.id);
  await p
    .getByTestId('lane-cost')
    .getByText(/Base.*9.*1.*2/)
    .waitFor();
  assert.equal(
    Number(
      (await db.order.findUniqueOrThrow({ where: { id: order.id } }))
        .shippingAmount,
    ),
    12,
  );
  console.log(
    'Lanes 7/0/14/0, weight, postal, category, currency, approval, CA22 → US7 → 12, now 23, frozen 12',
  );
}).finally(() => db.$disconnect());
