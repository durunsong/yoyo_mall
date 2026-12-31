const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { press, write } = require('./l10n-admin.cjs');
module.exports = async ({
  db,
  a,
  base,
  admin,
  fresh,
  shirt,
  code,
  titles,
  pack,
  words,
  counter,
  expectedStock,
  page: p,
  user,
}) => {
  const jp = code === 'ja-JP',
    country = code.slice(-2),
    currency = jp ? 'JPY' : 'EUR',
    amount = jp ? 2200 : 17.6,
    minor = jp ? 2200 : 1760;
  const black = shirt.variants.find(v => v.sku === shirt.sku + '-M'),
    name = words['棉质短袖'],
    variant = words['黑色 M'];
  const guest = await fresh(),
    visitor = await guest.newPage();
  let requests = 0,
    errors = 0;
  for (const page of [visitor, p]) {
    page.on('request', r => {
      if (r.url().startsWith(base)) requests++;
    });
    page.on('response', r => {
      if (r.url().startsWith(base) && r.status() >= 500) errors++;
    });
  }
  const measure = async (label, fn) => {
    const calls = counter.calls,
      t = Date.now(),
      prior = requests;
    await fn();
    const delta = counter.calls - calls;
    console.log(
      code,
      counter.disabled ? 'offline' : 'loaded',
      label,
      JSON.stringify({
        ms: Date.now() - t,
        requests: requests - prior,
        errors,
        delta,
      }),
    );
    assert.equal(delta, 0);
    assert.equal(errors, 0);
  };
  const go = (page, path) =>
    Promise.all([
      page.waitForResponse(r => r.url() === base + '/api/auth/session'),
      page.goto(path, { waitUntil: 'domcontentloaded' }),
    ]);
  const switchTo = async (page, label) => {
    await press(
      page,
      label === 'English' ? pack.navigation.changeLanguage : 'Change language',
    );
    await page.getByRole('menuitem', { name: label }).press('Enter');
  };
  const check = async page => {
    const main = page.locator('main');
    await main.getByRole('heading', { name, exact: true }).first().waitFor();
    await page
      .getByRole('button', { name: new RegExp(variant) })
      .first()
      .waitFor();
    await page
      .getByRole('button', { name: pack.product.addToCart, exact: true })
      .first()
      .waitFor();
    const head = await db.languagePackHead.findUniqueOrThrow({
      where: { locale: code },
    });
    await page
      .locator(`html[lang="${code}"][data-language-version^="${head.packId}"]`)
      .waitFor();
  };
  await measure('home', () => go(visitor, '/en-US'));
  await measure('language', async () => {
    await switchTo(visitor, jp ? '日本語' : 'Français');
    await visitor.waitForURL(base + '/' + code);
  });
  const search = visitor.locator('form[role=search]:visible input');
  await measure('alias', async () => {
    await visitor
      .getByPlaceholder(words['找夏装'], { exact: true })
      .first()
      .waitFor();
    await search.click();
    for (const text of ['夏季热卖', '夏装', '本周推荐'])
      await visitor.getByRole('option', { name: words[text] }).waitFor();
    await search.fill(words['棉衫']);
    await search.press('Enter');
    await visitor
      .locator('main')
      .getByText(name, { exact: true })
      .first()
      .waitFor();
  });
  const detail = `/${code}/products/${encodeURIComponent(shirt.slug)}`;
  await measure('detail', async () => {
    const result = visitor
      .locator(`main a[href="${detail}"]:visible`)
      .filter({ hasText: name });
    await result.click();
    await visitor.waitForURL(base + detail);
    await check(visitor);
    assert((await visitor.title()).includes(name), await visitor.title());
  });
  await measure('refresh', async () => {
    await visitor.setViewportSize({ width: 390, height: 844 });
    await go(visitor, detail);
    await check(visitor);
  });
  await guest.close();
  await require('./offline-sdk.cjs')(p);
  await measure('member', async () => {
    await go(p, '/en-US');
    await press(p, 'Shopping preferences');
    const select = name => p.getByRole('combobox', { name, exact: true });
    await select('Ship to').selectOption(country);
    await select('Language').selectOption(code);
    await write(
      p,
      '/api/shopping-preferences',
      () =>
        p
          .getByRole('button', { name: 'Confirm preferences', disabled: false })
          .press('Enter'),
      'PUT',
    );
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal(
      (await (await p.request.get('/api/shopping-preferences')).json())
        .previous,
      country + '.' + currency,
    );
    await go(p, detail);
    await check(p);
    await press(p, new RegExp(variant));
    await p.waitForURL(url => url.searchParams.get('variant') === black.id);
    await go(p, p.url());
    await check(p);
  });
  const main = p.locator('main');
  const line = { productId: shirt.id, variantId: black.id, quantity: 1 };
  const cart = async () =>
    assert.deepEqual(
      await db.cartItem.findMany({
        where: { userId: user.id },
        select: { productId: true, variantId: true, quantity: true },
      }),
      [line],
    );
  await measure('cart', async () => {
    await press(p, pack.product.addToCart);
    await p
      .getByRole('dialog')
      .getByText(name + ' · ' + variant)
      .first()
      .waitFor();
    await p.keyboard.press('Escape');
    await go(p, '/cart');
    await main
      .getByText(name + ' · ' + variant)
      .first()
      .waitFor();
    await cart();
    await switchTo(p, 'English');
    await main.getByText('Cotton shirt · Black M').first().waitFor();
    await cart();
    await switchTo(p, jp ? '日本語' : 'Français');
    await main
      .getByText(name + ' · ' + variant)
      .first()
      .waitFor();
    await cart();
  });
  const paymentIntentId = 'pi_' + randomUUID();
  // Only the channel is synthetic: use production amount checks, payment claim and ledger.
  assert(!process.env.STRIPE_SECRET_KEY);
  process.env.STRIPE_SECRET_KEY = 'offline-fixture';
  const { stripe } = require('../../src/lib/stripe');
  delete process.env.STRIPE_SECRET_KEY;
  stripe.customers.search = async () => ({ data: [] });
  stripe.customers.create = async () => ({ id: 'cus_fixture' });
  stripe.paymentIntents.create = async input => {
    assert.equal(input.amount, minor);
    assert.equal(input.currency, currency.toLowerCase());
    return {
      ...input,
      id: paymentIntentId,
      client_secret: 'pi_test_secret_fixture',
      status: 'requires_payment_method',
    };
  };
  const {
    initializeStripe,
  } = require('../../src/lib/payments/initialize-stripe');
  await p.route('**/api/payments/stripe/create-intent', async route => {
    const { orderId } = route.request().postDataJSON();
    const order = await db.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { user: true, items: true },
    });
    assert.equal(order.userId, user.id);
    assert.equal(order.transactionLocale, code);
    assert.equal(order.currency, currency);
    assert.equal(order.items[0].variantId, black.id);
    const data = await initializeStripe(order);
    await route.fulfill({ json: { success: true, data } });
  });
  let order;
  await measure('checkout', async () => {
    await press(main, pack.cart.proceedToCheckout);
    await p.locator('#country').selectOption(country);
    for (const [field, text] of Object.entries({
      firstName: 'Test',
      lastName: 'Buyer',
      address: 'Sample Road',
      city: jp ? 'Tokyo' : 'Paris',
      state: jp ? 'Tokyo' : 'Paris',
      postalCode: jp ? '1000001' : '75001',
      phone: jp ? '+819012345678' : '+33612345678',
    }))
      await p.locator('#' + field).fill(text);
    const submit = async label => {
      const [r] = await Promise.all([
        p.waitForResponse(
          r =>
            r.url() === base + '/api/orders' && r.request().method() === 'POST',
        ),
        press(main, label),
      ]);
      return r.json();
    };
    const response = await submit(pack.checkout.quote.review);
    assert(response.quote, JSON.stringify(response));
    assert.deepEqual(
      [response.quote.currency, response.quote.total],
      [currency, amount],
    );
    order = (await submit(pack.checkout.quote.confirm)).data;
    assert(order);
  });
  const stock = () =>
    db.inventory.findUniqueOrThrow({ where: { variantId: black.id } });
  await measure('payment', async () => {
    const pay = main.getByRole('button', {
      name: jp ? /.+を支払う$/ : /^Payer .+/,
    });
    await pay.click();
    await p.getByText('Fixture decline').first().waitFor();
    await require('./offline-sdk.cjs').checkKey(p);
    assert.equal((await stock()).reservedQuantity, 1);
    const {
      reconcileStripePayment,
    } = require('../../src/lib/payments/apply-stripe-transition');
    const settle = () =>
      reconcileStripePayment({
        paymentIntentId,
        eventType: 'payment_intent.succeeded',
        stripeStatus: 'succeeded',
        stripeCurrency: currency.toLowerCase(),
        receivedMinor: minor,
        stripeAmountInMinorUnits: minor,
      });
    assert.equal((await settle()).firstApplied, true);
    assert.equal((await settle()).firstApplied, false);
    await pay.press('Enter');
    await p.waitForURL(base + '/checkout/success?orderId=' + order.id);
    await main.getByText(order.orderNumber, { exact: false }).waitFor();
    assert.deepEqual(
      [(await stock()).quantity, (await stock()).reservedQuantity],
      [expectedStock, 0],
    );
  });
  const tracking = 'L10N-' + randomUUID();
  await a.goto('/admin/orders');
  await press(
    a.getByRole('row').filter({ hasText: order.orderNumber }),
    '开始备货',
  );
  for (const label of ['开始备货', '登记发货']) {
    if (label === '登记发货') {
      await a.getByLabel('承运商').selectOption('UPS');
      await a.getByLabel('跟踪号').fill(tracking);
    }
    await a.getByLabel('操作依据').fill('fixture');
    await press(a, label);
    await write(
      a,
      '/api/admin/orders/' + order.id,
      () => press(a, '确认执行：' + label),
      'PUT',
    );
  }
  await measure('order', async () => {
    await go(p, '/account/orders/' + order.id);
    await p.getByText(tracking, { exact: false }).first().waitFor();
  });
  const refund = require('./offline-refund.cjs')(
    order.id,
    admin.id,
    currency.toLowerCase(),
  );
  assert.equal((await refund()).refundedAmount, minor);
  const operation = await db.refundOperation.findFirstOrThrow({
    where: { payment: { orderId: order.id } },
  });
  assert.equal(operation.currency, currency);
  assert.equal(Number(operation.amountMinor), minor);
  const messages = await db.userNotification.findMany({
    where: { userId: user.id, link: '/account/orders/' + order.id },
  });
  assert.equal(messages.length, 3);
  for (const title of titles)
    assert(
      messages.some(
        m =>
          m.title === title &&
          m.messageLocale === code &&
          m.message.includes(order.orderNumber) &&
          m.emailState !== 'BLOCKED',
      ),
      title,
    );
  await measure('messages', async () => {
    await go(p, '/account/notifications');
    for (const title of titles)
      await p.getByRole('button', { name: title, exact: true }).waitFor();
  });
  console.log(
    code,
    'settled, shipped, refunded',
    currency,
    minor,
    black.sku,
    'stock',
    (await stock()).quantity,
    titles,
  );
};
