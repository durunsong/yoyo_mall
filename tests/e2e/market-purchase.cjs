const { openSearch } = require('./storefront-search.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
// Continue the existing guest session and catalog; never seed the order being tested.
module.exports = async function purchase({
  db,
  base,
  a,
  p,
  admin,
  id,
  white,
  us,
  rate,
  segment,
  save,
  fetchData,
  checkHistory,
  windowDates,
}) {
  const api = a.request,
    buyer = p.request,
    main = p.getByRole('main'),
    go = path => p.goto(path, { waitUntil: 'domcontentloaded' });
  const resource = 'product:' + id,
    detail = '/api/products/' + id;
  const click = (root, name) =>
    root.getByRole('button', { name, exact: true }).first().press('Enter');
  const copy = { title: 'Birch week', tag: 'Sale', description: 'Shelf offer' };
  const coupon = async (code, currency) => {
    const r = await api.put('/api/admin/promotions', {
      data: {
        marketId: us.id,
        code,
        isActive: true,
        updatedAt: null,
        currency,
        value: 5,
        usageLimit: 1,
        minimumAmount: 0,
        type: 'FIXED_AMOUNT',
        startsAt: windowDates.startsAt,
        expiresAt: windowDates.endsAt,
        promotion: {
          products: [id],
          'en-US': copy,
          'zh-CN': { title: '本周书架', tag: '特惠', description: '限时' },
        },
      },
    });
    assert.equal(r.status(), 200, await r.text());
  };
  await coupon('ORIGINAL', 'USD');
  await coupon('REPRICE', 'EUR');
  await Promise.all([
    p.waitForResponse(r => r.url().includes('/api/announcements?') && r.ok()),
    go('/en-US/deals'),
  ]);
  const [consent] = await Promise.all([
    p.waitForResponse(
      r => r.url() === base + '/api/shopping-events' && r.request().method() === 'POST',
    ),
    click(p, /Allow anonymous shopping/),
  ]);
  assert.ok(consent.ok());
  await p.getByRole('button', { name: /Stop analytics/ }).waitFor();
  await p.locator('#offer-ORIGINAL a').first().click();
  await p.waitForURL('**/en-US/products/birch-shelf');
  const shared = p.url();
  await go(shared);
  await main.getByRole('heading', { name: 'Birch Bookcase' }).first().waitFor();
  await go('/products');
  const box = await openSearch(p);
  await box.fill('bookcase');
  await box.press('Enter');
  await p.waitForURL(/search=bookcase/);
  await main.locator('a[href$="/products/birch-shelf"]').first().click();
  await p.getByRole('button', { name: /White/ }).first().click();
  await click(p, 'Add to Cart');
  await p.locator('#header-cart-target').click();
  await p
    .getByRole('dialog')
    .getByText(/Birch Bookcase/)
    .first()
    .waitFor();
  await p.keyboard.press('Escape');
  if (segment === 'locale') {
    await save('product', id, [{ resource, field: 'shortDesc', text: '' }]);
    assert.equal((await fetchData(detail)).shortDesc, '可调层板');
    await go('/zh-CN');
    await go('/cart');
    await main
      .getByText(/白桦书架/)
      .first()
      .waitFor();
    assert.equal(
      (await (await buyer.get('/api/shopping-preferences')).json()).previous,
      'US.USD',
    );
    await go('/en-US');
    await go('/cart');
    await main
      .getByText(/Birch Bookcase/)
      .first()
      .waitFor();
  }
  await go('/cart');
  await click(main, 'Proceed to Checkout');
  await p.locator('#login-email').waitFor();
  const account = {
    name: 'Shelf Buyer',
    email: randomUUID() + '@example.invalid',
    password: randomUUID(),
  };
  assert.equal(
    (await buyer.post('/api/auth/register', { data: account })).status(),
    201,
  );
  const { id: userId } = await db.user.findUniqueOrThrow({
    where: { email: account.email },
  });
  const line = { userId, productId: id, variantId: white.id, quantity: 1 };
  await db.cartItem.create({ data: line });
  await p.locator('#login-email').fill(account.email);
  await p.locator('#login-password').fill(account.password);
  await p.locator('form:has(#login-email) button[type=submit]').click();
  await click(p, 'Merge into my cart');
  await main.locator('[role=spinbutton][aria-valuenow="2"]:enabled').waitFor();
  const cart = () =>
    db.cartItem.findMany({
      where: { userId },
      select: {
        productId: true,
        variantId: true,
        quantity: true,
        userId: true,
      },
    });
  assert.deepEqual(await cart(), [{ ...line, quantity: 2 }]);
  if (segment === 'locale') return;
  const prefs = '/api/shopping-preferences';
  const read = async () => await (await buyer.get(prefs)).json();
  const { previous, markets, owner } = await read();
  assert.equal(owner, userId);
  const preference = {
    owner,
    previous,
    country: 'US',
    currency: 'USD',
    locale: 'en-US',
    revision: markets.find(m => m.country === 'US').revision,
  };
  const { version } = await (
    await buyer.put(prefs, { data: { ...preference, preview: true } })
  ).json();
  assert.ok(
    (await buyer.put(prefs, { data: { ...preference, version } })).ok(),
  );
  const address = {
    firstName: 'Test',
    lastName: 'Buyer',
    country: 'US',
    addressLine1: 'New Road',
    city: 'Test',
    state: 'CA',
    postalCode: '90000',
    phone: '2025550100',
  };
  assert.ok((await buyer.post('/api/user/addresses', { data: address })).ok());
  const savedAddress = await db.address.findFirstOrThrow({ where: { userId } });
  await go('/cart');
  await main.getByText('$200.00', { exact: true }).first().waitFor();
  const apply = async code => {
    await main.getByLabel('Coupon Code', { exact: true }).fill(code);
    await click(main, 'Apply');
    await main.getByRole('button', { name: 'Remove coupon' }).waitFor();
  };
  await apply('ORIGINAL');
  const modal = p.getByRole('dialog', { name: 'Shopping preferences' });
  for (const confirm of [false, true]) {
    await click(main, 'Shopping preferences');
    await modal.getByLabel('Transaction currency').selectOption('EUR');
    await click(modal, 'Confirm preferences');
    await modal.getByText(/ORIGINAL.*no longer applies/).waitFor();
    await click(modal, confirm ? 'Apply new prices' : 'Cancel');
    await modal.waitFor({ state: 'detached' });
    assert.equal((await read()).previous, confirm ? 'US.EUR' : 'US.USD');
    assert.equal(await p.locator('html').getAttribute('lang'), 'en-US');
    assert.deepEqual(await db.address.findMany({ where: { userId } }), [
      savedAddress,
    ]);
    assert.deepEqual(await cart(), [{ ...line, quantity: 2 }]);
    assert.equal(await db.couponRedemption.count(), 0);
    if (!confirm)
      await main.getByRole('button', { name: 'Remove coupon' }).waitFor();
  }
  await main.getByText('€160.00', { exact: true }).first().waitFor();
  await main.getByLabel('Coupon Code', { exact: true }).waitFor();
  await go('/cart');
  await main.getByText('€160.00', { exact: true }).first().waitFor();
  await apply('REPRICE');
  await require('./offline-sdk.cjs')(p);
  await click(main, /Proceed to Checkout/);
  await p.locator('#checkoutCoupon').fill('REPRICE');
  const orders = '/api/orders';
  const submit = async name => {
    const pending = p.waitForResponse(
      r => r.url() === base + orders && r.request().method() === 'POST',
    );
    await click(main, name);
    return pending;
  };
  // Hold nothing on stale quotes. Race two confirmations on the next quote.
  const reviewed = await submit(/Review total/);
  const { quote } = await reviewed.json();
  assert.deepEqual(
    [
      quote.currency,
      quote.subtotal,
      quote.discount,
      quote.shipping,
      quote.tax,
      quote.insurance,
      quote.duty,
      quote.total,
    ],
    ['EUR', 160, 5, 0, 0, 0, 0, 155],
  );
  const current = await rate('EUR', 0.8, 2);
  const changed = await submit(/Confirm and continue/);
  assert.equal((await changed.json()).error, 'QUOTE_CHANGED');
  await main.getByText(/Quote changed or expired/).waitFor();
  const stock = () =>
    db.inventory.findUniqueOrThrow({ where: { variantId: white.id } });
  assert.equal((await stock()).reservedQuantity, 0);
  assert.equal(await db.couponRedemption.count(), 0);
  assert.equal(await db.order.count({ where: { userId } }), 0);
  let replay;
  await p.route(
    '**/api/orders',
    async r => {
      replay = buyer.post(orders, { data: r.request().postDataJSON() });
      await r.continue();
    },
    { times: 1 },
  );
  const paymentIntentId = randomUUID();
  const intent = '**/api/payments/stripe/create-intent';
  await p.route(intent, async r => {
    const { orderId } = r.request().postDataJSON();
    const pending = await db.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    assert.equal(pending.userId, userId);
    await db.payment.create({
      data: {
        orderId,
        provider: 'stripe',
        providerTransactionId: paymentIntentId,
        paymentMethod: 'CREDIT_CARD',
        amount: pending.totalAmount,
        currency: pending.currency,
      },
    });
    await r.fulfill({
      json: { success: true, data: { clientSecret: 'pi_test_secret_fixture' } },
    });
  });
  const result = await submit(/Confirm and continue/);
  const { data: order } = await result.json();
  const orderId = order.id;
  assert.equal((await (await replay).json()).data.id, orderId);
  assert.equal(await db.order.count({ where: { userId } }), 1);
  assert.equal((await stock()).reservedQuantity, 2);
  assert.equal(await db.couponRedemption.count(), 1);
  const item = await db.orderItem.findFirstOrThrow({ where: { orderId } });
  assert.deepEqual(
    [
      item.productId,
      item.variantId,
      item.quantity,
      item.productSnapshot.pricing.versionId,
    ],
    [id, white.id, 2, current.id],
  );
  const newQuote = result.request().postDataJSON().quoteId;
  assert.ok(newQuote && newQuote !== quote.id);
  const pay = main.getByRole('button', { name: /€155\.00/ });
  await pay.click();
  await p.getByText('Fixture decline').first().waitFor();
  await require('./offline-sdk.cjs').checkKey(p);
  const {
    reconcileStripePayment,
  } = require('../../src/lib/payments/apply-stripe-transition');
  const settle = () =>
    reconcileStripePayment({
      paymentIntentId,
      eventType: 'payment_intent.succeeded',
      stripeStatus: 'succeeded',
      stripeCurrency: 'eur',
      receivedMinor: 15500,
      stripeAmountInMinorUnits: 15500,
    });
  const early = process.env.YOYO_EARLY_PAID === '1';
  if (early) assert.equal((await settle()).firstApplied, true);
  await pay.press('Enter');
  await p.waitForURL(base + '/checkout/success?orderId=' + orderId);
  if (!early) {
    await main.getByText('Checking payment status').waitFor();
    assert.equal((await settle()).firstApplied, true);
  }
  assert.equal((await settle()).firstApplied, false);
  await main.getByText(order.orderNumber, { exact: false }).waitFor();
  assert.deepEqual(
    [(await stock()).quantity, (await stock()).reservedQuantity],
    [6, 0],
  );
  for (const code of ['ORIGINAL', 'REPRICE'])
    assert.equal(
      (await db.coupon.findUniqueOrThrow({ where: { code } })).usageCount,
      code === 'REPRICE' ? 1 : 0,
    );
  // A second basket must not reuse a quote after EUR is withdrawn.
  const fresh = reviewed.request().postDataJSON();
  delete fresh.couponCode;
  assert.deepEqual(await cart(), []);
  assert.ok((await buyer.post('/api/cart', { data: fresh.items[0] })).ok());
  const savedQuote = (await (await buyer.post(orders, { data: fresh })).json())
    .quote;
  assert.ok(
    savedQuote,
    'new cart must support a second quote before EUR is withdrawn',
  );
  assert.equal(savedQuote.currency, 'EUR');
  await db.marketConfig.update({
    where: { id: us.id },
    data: { allowedCurrencies: ['USD'] },
  });
  const invalid = await buyer.post(orders, {
    data: { ...fresh, quoteId: savedQuote.id },
  });
  assert.equal((await invalid.json()).error, 'INVALID_CURRENCY');
  assert.equal(await db.order.count({ where: { userId } }), 1);
  console.log(
    segment,
    'US.USD → US.EUR: cancelled then confirmed, 2 × 80 - 5, stale blocked, paid',
    early ? 'before' : 'after',
    'return, disabled EUR rejected',
  );
  const confirmed = await db.order.findUniqueOrThrow({
    where: { id: orderId },
  });
  assert.deepEqual(
    [
      confirmed.checkoutAttemptId,
      confirmed.shippingAddressId,
      confirmed.transactionLocale,
      confirmed.marketId,
      confirmed.couponCode,
      confirmed.currency,
    ],
    [newQuote, savedAddress.id, 'en-US', us.id, 'REPRICE', 'EUR'],
  );
  const trace = await require('./market-aftersale.cjs')({
    db,
    a,
    p,
    order,
    item,
    adminId: admin.id,
    click,
  });
  await checkHistory();
  assert.equal((await stock()).quantity, 6);
  assert.equal(
    await db.couponRedemption.count({ where: { status: 'REDEEMED' } }),
    1,
  );
  console.log(
    'Reconciled EUR 155 - 55 - 100 = 0',
    JSON.stringify({
      segment,
      product: id,
      variant: white.id,
      quote: newQuote,
      orderId,
      paymentIntentId,
      ...trace,
    }),
  );
};
