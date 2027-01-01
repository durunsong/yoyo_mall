const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_promotions_test');
assert.equal(process.env.YOYO_PROMOTIONS_TEST, '1');
const db = createPrisma();
const base = 'http://127.0.0.1:35026';
require('./admin-session.cjs')(
  db,
  base,
  async ({ a, id, ctx, localOnly, login }) => {
    const setup = countryCode =>
      db.marketConfig.create({
        data: {
          countryCode,
          countryName: countryCode,
          currency: 'USD',
          taxRate: 0,
          dutyRate: 0,
          insuranceRate: 0,
          quoteTtlSeconds: 300,
          shippingZones: {
            create: { name: countryCode, code: countryCode, baseFee: 0 },
          },
        },
      });
    const market = await setup('US');
    await setup('CA');
    const code = 'LAST5';
    const api = '/api/admin/promotions';
    await a.goto('/admin/promotions');
    const field = name => a.locator(`[name="${name}"]`);
    await field('code').fill(code);
    await field('market').selectOption(`${market.id}:USD`);
    await field('value').fill('5');
    await field('minimumAmount').fill('100');
    for (const [name, minutes] of [
      ['startsAt', -10],
      ['expiresAt', 10],
    ])
      await field(name).fill(
        new Date(Date.now() + 60000 * minutes).toISOString().slice(0, 16),
      );
    await field('products').selectOption(id);
    for (const [lang, title] of [
      ['zh-CN', '限时满减'],
      ['en-US', 'One spot left'],
    ])
      for (const key of ['title', 'description', 'tag'])
        await field(lang + key).fill(key === 'title' ? title : title + key);
    await a.getByRole('button', { name: '预览资格' }).click();
    await a.getByText(/优惠 5，剩余 1/).waitFor();
    assert.equal(await db.coupon.count(), 0);
    const saved = a.waitForResponse(
      r => r.url() === base + api && r.request().method() === 'PUT',
    );
    await a.getByRole('button', { name: '保存活动' }).click();
    const response = await saved;
    assert.equal(response.status(), 200);
    const draft = response.request().postDataJSON();
    const current = () => db.coupon.findUniqueOrThrow({ where: { code } });
    const coupon = await current();
    const couponId = coupon.id;
    const save = async patch => {
      const data = {
        ...draft,
        updatedAt: (await current()).updatedAt.toISOString(),
        ...patch,
      };
      const r = await ctx.request.put(api, { data });
      assert.equal(r.status(), 200);
    };
    assert.equal((await ctx.request.put(api, { data: draft })).status(), 409);
    const report = await (
      await ctx.request.get('/api/admin/translations?locale=en-US')
    ).json();
    assert.equal(
      report.rows.filter(r => r.resource === 'promotion:' + couponId).length,
      3,
    );
    const prefs = async (request, country, locale) => {
      const url = '/api/shopping-preferences';
      const { owner, markets, previous } = await (
        await request.get(url)
      ).json();
      const body = {
        owner,
        previous,
        country,
        currency: 'USD',
        locale,
        revision: markets.find(m => m.country === country).revision,
      };
      const { version } = await (
        await request.put(url, { data: { ...body, preview: true } })
      ).json();
      assert.equal(
        (await request.put(url, { data: { ...body, version } })).status(),
        200,
      );
    };
    const createBuyer = async () => {
      const browser = await ctx
        .browser()
        .newContext({ baseURL: base, locale: 'en-US' });
      browser.setDefaultTimeout(9000);
      await browser.route('**/*', localOnly);
      const page = await browser.newPage();
      const email = await login(page, browser);
      const { request } = browser;
      await prefs(request, 'US', 'en-US');
      const items = [{ productId: id, quantity: 2 }];
      const body = {
        items,
        currency: 'USD',
        couponCode: code,
        paymentMethod: 'CREDIT_CARD',
        shippingAddress: {
          email,
          firstName: 'Test',
          lastName: 'Buyer',
          country: 'US',
          city: 'Test',
          state: 'CA',
          postalCode: '90000',
          phone: '2025550100',
          addressLine1: 'Test Road',
        },
      };
      const order = async quoteId =>
        (
          await request.post('/api/orders', { data: { ...body, quoteId } })
        ).json();
      const review = async () => {
        const result = await order();
        assert.equal(result.error, 'QUOTE_REQUIRED');
        assert.equal(result.quote.total, 95);
        return result.quote.id;
      };
      const add = async quantity =>
        assert.ok(
          (
            await request.post('/api/cart', {
              data: { productId: id, quantity },
            })
          ).ok(),
        );
      const validate = async data =>
        (
          await request.post('/api/coupons/validate', {
            data: data ?? { code },
          })
        ).json();
      const estimate = async (
        country = 'US',
        quantity = 2,
        couponCode = code,
      ) =>
        (
          await request.post('/api/orders/estimate', {
            data: {
              country,
              items: [{ productId: id, quantity }],
              currency: 'USD',
              couponCode,
            },
          })
        ).json();
      return { browser, page, request, order, review, add, validate, estimate };
    };
    const one = await createBuyer();
    const { page, request, estimate, validate } = one;
    assert.equal((await request.put(api, { data: draft })).status(), 403);
    await prefs(request, 'CA', 'en-US');
    await page.goto('/deals');
    assert.doesNotMatch(await page.locator('body').innerText(), /LAST5/);
    assert.equal((await estimate('CA')).error, 'COUPON_SCOPE');
    await prefs(request, 'US', 'zh-CN');
    await page.goto('/deals');
    await page.getByRole('heading', { name: '限时满减' }).waitFor();
    await prefs(request, 'US', 'en-US');
    await Promise.all([
      page.waitForResponse(
        r => r.url() === base + '/api/cart' && r.request().method() === 'GET' && r.ok(),
      ),
      page.goto('/deals'),
    ]);
    const article = page.getByRole('article').filter({ hasText: 'LAST5' });
    assert.match(await article.innerText(), /One spot left[\s\S]*UTC/);
    await Promise.all([
      page.waitForResponse(
        r => r.url() === `${base}/api/products/${id}/realtime` && r.ok(),
      ),
      article.getByRole('link', { name: 'A', exact: true }).click(),
    ]);
    const adding = page.waitForResponse(
      r => r.url() === base + '/api/cart' && r.request().method() === 'POST',
    );
    await page
      .getByRole('button', { name: 'Add to Cart', exact: true })
      .first()
      .click();
    assert.ok((await adding).ok());
    assert.equal((await validate()).error, 'COUPON_MIN_AMOUNT');
    assert.equal((await estimate('US', 1)).error, 'COUPON_MIN_AMOUNT');
    await page.goto('/deals');
    await article.getByText(/Minimum not met/).waitFor();
    await one.add(1);
    assert.equal((await validate()).data.coupon.name, 'One spot left');
    const marketing = await require('./localized-offer.cjs')(db, a, coupon);
    await marketing.publish('promotion');
    await prefs(request, 'US', 'ja-JP');
    await page.goto('/ja-JP/deals');
    await page.getByRole('heading', { name: '冬の特典' }).waitFor();
    assert.match(await article.innerText(), /対象商品限定/);
    await page.goto('/cart');
    const localized = (await validate()).data;
    assert.equal(localized.coupon.name, '冬の特典');
    assert.equal(localized.coupon.code, code);
    assert.equal((await estimate()).estimate.total, 95);
    await prefs(request, 'CA', 'en-US');
    await page.goto('/ja-JP/deals');
    assert.equal(await article.count(), 0);
    assert.equal((await estimate('CA')).error, 'COUPON_SCOPE');
    await prefs(request, 'US', 'ja-JP');
    await save({ startsAt: new Date(Date.now() + 60000).toISOString() });
    await page.goto('/ja-JP/deals');
    assert.equal(await article.count(), 0);
    assert.equal((await validate()).error, 'INVALID_COUPON');
    await save({});
    await prefs(request, 'US', 'en-US');
    console.log(
      'E4: Japanese active coupon, USD 100 → 95 unchanged, future and out-of-market rejected OK',
    );
    assert.equal((await estimate()).estimate.total, 95);
    await db.coupon.create({
      data: { code: 'OTHER', type: 'FIXED_AMOUNT', value: 2, name: 'Second' },
    });
    assert.equal((await estimate('US', 2, 'OTHER')).estimate.total, 98);
    assert.equal(
      (await validate({ code, couponCode: 'OTHER' })).error,
      'INVALID_COUPON',
    );
    const stale = await one.review();
    await save({ expiresAt: new Date(Date.now() - 1000).toISOString() });
    assert.equal((await one.order(stale)).error, 'INVALID_COUPON');
    assert.equal((await estimate()).error, 'INVALID_COUPON');
    await page.goto('/deals');
    assert.equal(await article.count(), 0);
    await save({});
    assert.equal((await one.order(stale)).error, 'QUOTE_CHANGED');
    const two = await createBuyer();
    await two.add(2);
    const buyers = [one, two];
    const reviews = await Promise.all(buyers.map(b => b.review()));
    assert.equal(await db.couponRedemption.count(), 0);
    const results = await Promise.all(
      buyers.map((b, i) => b.order(reviews[i])),
    );
    assert.equal(results.filter(r => r.success).length, 1);
    const winner = results.findIndex(r => r.success);
    const loser = buyers[1 - winner];
    const first = results[winner].data;
    assert.ok(
      ['TRANSACTION_CONFLICT', 'COUPON_LIMIT_REACHED'].includes(
        results[1 - winner].error,
      ),
    );
    assert.equal((await loser.validate()).error, 'COUPON_LIMIT_REACHED');
    assert.equal(
      await db.couponRedemption.count({ where: { couponId, status: 'HELD' } }),
      1,
    );
    await a.goto('/admin/orders/' + first.id);
    const cancelled = a.waitForResponse(
      r => r.url().endsWith(first.id) && r.request().method() === 'PUT',
    );
    await a.getByRole('button', { name: '核对并取消订单' }).press('Enter');
    assert.equal((await cancelled).status(), 200);
    assert.equal(
      await db.couponRedemption.count({
        where: { couponId, status: 'RELEASED' },
      }),
      1,
    );
    const fresh = await loser.review();
    const paid = (await loser.order(fresh)).data;
    assert.equal((await loser.order(fresh)).data.id, paid.id);
    const paymentIntentId = randomUUID();
    await db.payment.create({
      data: {
        orderId: paid.id,
        provider: 'stripe',
        providerTransactionId: paymentIntentId,
        paymentMethod: 'CREDIT_CARD',
        amount: 95,
        currency: 'USD',
      },
    });
    const {
      reconcileStripePayment,
    } = require('../../src/lib/payments/apply-stripe-transition');
    for (const expected of [true, false])
      assert.equal(
        (
          await reconcileStripePayment({
            paymentIntentId,
            eventType: 'payment_intent.succeeded',
            stripeStatus: 'succeeded',
            stripeCurrency: 'usd',
            receivedMinor: 9500,
            stripeAmountInMinorUnits: 9500,
          })
        ).firstApplied,
        expected,
      );
    await save({ isActive: false });
    assert.equal((await current()).usageCount, 1);
    assert.equal(
      await db.couponRedemption.count({
        where: { couponId, status: 'REDEEMED' },
      }),
      1,
    );
    const history = (
      await (await loser.request.get('/api/orders/' + paid.id)).json()
    ).data;
    assert.deepEqual(
      [history.couponCode, Number(history.totalAmount), history.currency],
      [code, 95, 'USD'],
    );
    assert.equal(await db.order.count(), 2);
    assert.equal(await db.couponRedemption.count(), 2);
    console.log(
      'Promotion: UTC bilingual preview, US vs CA, 50/100, expiry, changed quote, two buyers, cancel/release, replay, paid 95 unchanged after closure',
    );
  },
)
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
    await require('../../src/lib/prisma').prisma.$disconnect();
  });
