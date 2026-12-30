const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const login = require('./admin-session.cjs');

// Run after the legacy USD journey. Local PostgreSQL, simulated Stripe transport only.
module.exports = async (db, base) =>
  login(db, base, async ({ a: page, id, ctx, email }) => {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const market = await db.marketConfig.update({
      where: { countryCode: 'US' },
      data: { allowedCurrencies: ['USD', 'EUR'] },
    });
    const publish = revision =>
      db.rateVersion.create({
        data: {
          pair: 'EUR/USD',
          revision,
          base: 'USD',
          target: 'EUR',
          rate: 0.8,
          precision: 2,
          adjustment: 0,
          rounding: 'HALF_UP',
          reversible: false,
          startsAt: new Date(Date.now() - 1000),
          endsAt: new Date(Date.now() + 300000),
          source: 'fixture',
          operator: 'test',
        },
      });
    await publish(1);
    const code = 'MARKET5';
    await db.coupon.create({
      data: {
        code,
        name: code,
        type: 'FIXED_AMOUNT',
        value: 5,
        marketId: market.id,
        currency: 'EUR',
      },
    });
    const endpoint = '/api/shopping-preferences';
    const select = async (country, currency, locale) => {
      const { owner, previous, markets } = await (
        await ctx.request.get(endpoint)
      ).json();
      const data = {
        owner,
        previous,
        country,
        currency,
        locale,
        revision: markets.find(m => m.country === country).revision,
      };
      const { version } = await (
        await ctx.request.put(endpoint, { data: { ...data, preview: true } })
      ).json();
      assert.equal(
        (
          await ctx.request.put(endpoint, { data: { ...data, version } })
        ).status(),
        200,
      );
    };
    await select('US', 'USD', 'en-US');
    assert.ok(
      (
        await ctx.request.post('/api/user/addresses', {
          data: {
            firstName: 'Test',
            lastName: 'Buyer',
            country: 'US',
            addressLine1: 'New Road',
            city: 'Test',
            state: 'CA',
            postalCode: '90000',
            phone: '2025550100',
          },
        })
      ).ok(),
    );
    assert.ok(
      (
        await ctx.request.post('/api/cart', {
          data: { productId: id, quantity: 1 },
        })
      ).ok(),
    );
    await require('./offline-sdk.cjs')(page);
    const main = page.locator('main');
    const click = name => main.getByRole('button', { name }).first().click();
    await page.goto('/cart');
    await main.getByText('$50.00', { exact: true }).first().waitFor();
    await click('Shopping preferences');
    const modal = page.getByRole('dialog', { name: 'Shopping preferences' });
    await modal.getByLabel('Transaction currency').selectOption('EUR');
    await modal.getByRole('button', { name: 'Confirm preferences' }).click();
    await modal.getByRole('button', { name: 'Apply new prices' }).click();
    await main.getByText('€40.00', { exact: true }).first().waitFor();
    await click(/Proceed to Checkout/);
    await page.locator('#checkoutCoupon').fill(code);
    const orders = '/api/orders';
    const submit = async name => {
      const pending = page.waitForResponse(
        r => r.url() === base + orders && r.request().method() === 'POST',
      );
      await click(name);
      return pending;
    };
    const review = await submit(/Review total/);
    const { quote } = await review.json();
    assert.equal(quote.total, 35);
    const { items, currency, couponCode } = review.request().postDataJSON();
    const estimate = await ctx.request.post('/api/orders/estimate', {
      data: { items, currency, couponCode, country: 'US' },
    });
    const totals = (await estimate.json()).estimate;
    assert.equal(totals.currency, 'EUR');
    for (const key of [
      'subtotal',
      'shipping',
      'duty',
      'insurance',
      'tax',
      'discount',
      'total',
    ])
      assert.equal(totals[key], quote[key]);
    const version = await publish(2);
    const changed = await submit(/Confirm and continue/);
    assert.equal((await changed.json()).error, 'QUOTE_CHANGED');
    await main.getByText(/Quote changed or expired/).waitFor();
    const where = { userId: user.id };
    assert.equal(await db.order.count({ where }), 0);
    const inventory = () =>
      db.inventory.findUniqueOrThrow({ where: { productId: id } });
    const before = await inventory();
    assert.equal(before.reservedQuantity, 1); // pre-existing fixture hold
    const intent = '**/api/payments/stripe/create-intent';
    await page.route(
      intent,
      r => r.fulfill({ status: 503, json: { success: false } }),
      { times: 1 },
    );
    let peer;
    await page.route(
      '**/api/orders',
      async r => {
        const body = r.request().postDataJSON();
        peer = ctx.request.post(orders, { data: body });
        await r.continue();
      },
      { times: 1 },
    );
    const pending = page.waitForResponse(intent);
    const created = await submit(/Confirm and continue/);
    const { data: order } = await created.json();
    assert.equal((await (await peer).json()).data.id, order.id);
    await pending;
    assert.equal(await db.order.count({ where }), 1);
    assert.equal((await inventory()).reservedQuantity, 2);
    assert.deepEqual([order.currency, Number(order.totalAmount)], ['EUR', 35]);
    const orderId = order.id;
    const line = await db.orderItem.findFirstOrThrow({ where: { orderId } });
    assert.equal(line.productSnapshot.pricing.versionId, version.id);
    const fresh = review.request().postDataJSON();
    delete fresh.couponCode;
    const old = (await (await ctx.request.post(orders, { data: fresh })).json())
      .quote;
    assert.equal(old.currency, 'EUR');
    await db.marketConfig.update({
      where: { id: market.id },
      data: { allowedCurrencies: ['USD'] },
    });
    const denied = await ctx.request.post(orders, {
      data: { ...fresh, quoteId: old.id },
    });
    assert.equal((await denied.json()).error, 'INVALID_CURRENCY');
    assert.equal(await db.order.count({ where }), 1);
    await db.product.update({ where: { id }, data: { price: 99 } });
    await db.marketConfig.create({
      data: {
        countryCode: 'GB',
        countryName: 'Britain',
        currency: 'GBP',
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: { create: { name: 'British', code: 'GB', baseFee: 0 } },
      },
    });
    await select('GB', 'GBP', 'zh-CN');
    const paymentIntentId = randomUUID();
    await page.route(intent, async r => {
      assert.deepEqual(r.request().postDataJSON(), { orderId, resume: true });
      await db.payment.create({
        data: {
          orderId,
          provider: 'stripe',
          providerTransactionId: paymentIntentId,
          paymentMethod: 'CREDIT_CARD',
          amount: 35,
          currency: 'EUR',
        },
      });
      await r.fulfill({
        json: {
          success: true,
          data: { clientSecret: 'pi_test_secret_fixture' },
        },
      });
    });
    await page.goto('/checkout?orderId=' + orderId);
    await click('继续支付原订单');
    const pay = main.getByRole('button', { name: /€35\.00/ });
    await pay.click();
    await page.getByText('Fixture decline').first().waitFor();
    await pay.press('Enter');
    await page.waitForURL(base + '/checkout/success?orderId=' + orderId);
    const {
      reconcileStripePayment,
    } = require('../../src/lib/payments/apply-stripe-transition');
    const settle = stripeCurrency =>
      reconcileStripePayment({
        paymentIntentId,
        eventType: 'payment_intent.succeeded',
        stripeStatus: 'succeeded',
        stripeCurrency,
        receivedMinor: 3500,
        stripeAmountInMinorUnits: 3500,
      });
    await assert.rejects(settle('usd'), { code: 'AMOUNT_MISMATCH' });
    for (const expected of [true, false])
      assert.equal((await settle('eur')).firstApplied, expected);
    await main.getByText(order.orderNumber, { exact: false }).waitFor();
    assert.equal((await inventory()).quantity, before.quantity - 1);
    assert.equal((await inventory()).reservedQuantity, before.reservedQuantity);
    assert.equal(
      (await db.coupon.findUniqueOrThrow({ where: { code } })).usageCount,
      1,
    );
    const refund = require('./offline-refund.cjs')(orderId, user.id, 'eur');
    assert.equal((await refund(10)).refundedAmount, 1000);
    assert.equal((await refund()).refundedAmount, 3500);
    const paid = await db.payment.findFirstOrThrow({
      where: { orderId },
      include: { refunds: true },
    });
    assert.equal(paid.currency, 'EUR');
    assert.deepEqual(
      paid.refunds.map(r => [r.currency, Number(r.amountMinor)]).sort(),
      [
        ['EUR', 1000],
        ['EUR', 2500],
      ],
    );
    console.log(
      'EUR 40 - 5: rate revision, concurrent confirmation, withdrawn currency, Chinese resume, wrong currency rejected, replay and refunds 10 + 25',
    );
  });
