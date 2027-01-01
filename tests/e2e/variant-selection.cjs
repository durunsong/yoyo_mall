const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_variant_test');
assert.equal(process.env.YOYO_VARIANT_TEST, '1');
const prisma = createPrisma();
const base = 'http://127.0.0.1:35013';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await require('./market-prices.cjs')(prisma, base, browser);
    await require('./catalog-language.cjs')(prisma, base, browser);
    const key = randomUUID();
    const name = 'Options' + key.slice(0, 8);
    const product = await prisma.product.create({
      data: {
        name,
        price: 40,
        sku: key,
        slug: key,
        status: 'PUBLISHED',
        category: { create: { name, slug: key } },
        images: {
          create: [0, 1].map(i => ({
            url: `/test-${i}.png`,
            sortOrder: i,
            alt: `photo ${i}`,
          })),
        },
      },
      include: { images: { orderBy: { sortOrder: 'asc' } } },
    });
    const variants = await Promise.all(
      ['Ocean', 'Sand'].map((color, i) =>
        prisma.productVariant.create({
          data: {
            name: color,
            sku: `${name}-${i}`,
            productId: product.id,
            price: 40 + 20 * i,
            imageId: product.images[i].id,
            inventory: { create: { quantity: 3 } },
            attributes: { create: { name: 'Color', value: color } },
          },
        }),
      ),
    );
    await prisma.marketConfig.upsert({
      where: { countryCode: 'US' },
      update: {},
      create: {
        countryCode: 'US',
        countryName: 'Test',
        currency: 'USD',
        dutyRate: 0,
        taxRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: { create: { name, code: key, baseFee: 0 } },
      },
    });
    const context = async mobile => {
      const ctx = await browser.newContext({
        baseURL: base,
        locale: mobile ? 'zh-CN' : 'en-US',
        hasTouch: mobile,
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1280, height: 900 },
      });
      ctx.setDefaultTimeout(9000);
      // Do not resolve every localhost request a second time during a login
      // navigation. Intercept only external traffic and the image fixtures.
      await ctx.route(
        url =>
          url.origin !== base ||
          url.pathname === '/_next/image' ||
          url.pathname.startsWith('/test-'),
        route =>
          new URL(route.request().url()).origin === base
            ? route.fulfill({ contentType: 'image/png', body: png })
            : route.abort(),
      );
      return ctx;
    };
    const ctx = await context(false);
    const page = await ctx.newPage();
    const detail = `/en-US/products/${product.slug}`;
    const btn = (p, name) => p.getByRole('button', { name }).first();
    const go = async (p, path) => {
      if (path.startsWith('/admin/')) return p.goto(path);
      const ready = p.waitForResponse(r =>
        r.url().includes('/api/announcements?'),
      );
      await p.goto(path, { waitUntil: 'domcontentloaded' });
      await ready;
    };
    await go(page, '/products?search=' + name);
    const funnel = process.env.YOYO_FUNNEL_E2E === '1';
    let visitId;
    if (funnel) {
      assert(!process.env.STRIPE_SECRET_KEY);
      assert(!(await ctx.cookies()).some(c => c.name === 'shopping_visit'));
      await btn(page, /Allow anonymous shopping/).click();
      await btn(page, /Stop analytics/).waitFor();
      visitId = (await ctx.cookies()).find(
        c => c.name === 'shopping_visit',
      ).value;
      await go(page, '/products?search=' + name);
    }
    const events = () => prisma.shoppingEvent.findMany({ where: { visitId } });
    const card = page.locator(`main a[href="${detail}"]`).first();
    if (funnel) {
      await card.scrollIntoViewIfNeeded();
      for (
        let i = 0;
        i < 50 && !(await events()).some(e => e.kind === 'exposure');
        i++
      )
        await page.waitForTimeout(60);
      assert(
        (await events()).some(
          e => e.kind === 'exposure' && e.source === 'list',
        ),
      );
    }
    await card.press('Enter');
    await page.waitForURL(base + detail);
    const add = btn(page, /^Add to Cart$/);
    assert.equal(await add.isEnabled(), false);
    await btn(page, /View image 2/).press('Enter');
    await page
      .getByRole('button', { name: 'View image 2', pressed: true })
      .first()
      .waitFor();
    const journey = process.env.YOYO_JOURNEY === '1';
    if (journey) {
      assert(funnel);
      await btn(page, /Ocean/).press('Enter');
      await add.press('Enter');
      await page.locator('#header-cart-target').click();
      await page
        .getByRole('dialog')
        .getByText(name + ' · Ocean', { exact: true })
        .first()
        .waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({state:'hidden'});
      await go(page, '/cart');
      await require('./cart-language.cjs')(
        prisma,
        page,
        product,
        variants[0],
        true,
      );
      await btn(page, /Proceed to Checkout/).click();
    }
    const email = `${key}@example.invalid`,
      password = randomUUID();
    assert.equal(
      (
        await ctx.request.post('/api/auth/register', {
          data: { name, email, password },
        })
      ).status(),
      201,
    );
    await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
    if (!journey) await btn(page, /^Login$/).click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    const ready = page.waitForResponse(r => r.url() === base + '/api/cart');
    await page.locator('form:has(#login-email) button[type=submit]').click();
    if (journey) await btn(page, /Merge into my cart/).click();
    await ready;
    assert.equal(
      (await (await ctx.request.get('/api/cart')).json()).data.items.length,
      journey ? 1 : 0,
    );
    await ctx.request.post('/api/user/addresses', {
      data: {
        firstName: 'Test',
        lastName: 'Test',
        country: 'US',
        addressLine1: 'Street',
        city: 'Test',
        state: 'CA',
        postalCode: '90000',
        phone: '2025550100',
      },
    });
    if (funnel) {
      // Timeout on a duplicate detail view cannot block selecting or ordering.
      await page.route(
        '**/api/shopping-events',
        async route => {
          await new Promise(resolve => setTimeout(resolve, 2600));
          await route.abort().catch(() => {});
        },
        { times: 1 },
      );
    }
    await go(page, detail);
    for (const [i, v] of variants.entries()) {
      const choice = page.locator('#options').getByRole('button', { name: new RegExp(v.name) });
      await choice.focus();
      await choice.press('Enter');
      await page
        .getByRole('button', { name: `View image ${i + 1}`, pressed: true })
        .first()
        .waitFor();
      await page.getByText(new RegExp(v.sku)).first().waitFor();
      if (funnel && i === 0) {
        await page.route(
          '**/api/cart',
          r => r.fulfill({ status: 503, json: { success: false } }),
          { times: 1 },
        );
        const failed = page.waitForResponse(
          r => r.url() === base + '/api/cart' && r.status() === 503,
        );
        await add.press('Enter');
        await failed;
        await page.waitForResponse(
          r => r.url() === base + '/api/cart' && r.status() === 200,
        );
        assert.equal(
          (await events()).filter(e => e.kind === 'add').length,
          journey ? 1 : 0,
        );
      }
      await add.press('Enter');
      await page.locator('#header-cart-target').click();
      await page
        .getByRole('dialog')
        .getByText(new RegExp(v.sku))
        .first()
        .waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({state:'hidden'});
    }
    await go(page, '/cart');
    for (const v of variants)
      await page.locator('main').getByText(new RegExp(v.sku)).waitFor();
    if (journey) {
      await require('./cart-language.cjs')(
        prisma,
        page,
        product,
        variants[0],
        false,
      );
      // Two physical edits must return the same variant to the original count.
      for (const name of ['Increase quantity', 'Decrease quantity']) {
        const changed = page.waitForResponse(
          r => r.request().method() === 'PUT' && r.url().includes('/api/cart/'),
        );
        const buttons = page.locator('main').getByRole('button', { name });
        const lines = await (await ctx.request.get('/api/cart')).json();
        const index = lines.data.items.findIndex(
          r => r.variantId === variants[0].id,
        );
        assert(index >= 0);
        await buttons.nth(index).click();
        assert.equal((await changed).status(), 200);
      }
    }
    if (journey) await require('./offline-sdk.cjs')(page);
    await btn(page, /Proceed to Checkout/).click();
    await page.locator('#phone').waitFor();
    if (journey) {
      const code = randomUUID().toUpperCase();
      await prisma.coupon.create({
        data: {
          code,
          name: code,
          type: 'FIXED_AMOUNT',
          value: 40,
          usageLimit: 1,
        },
      });
      await page.locator('#checkoutCoupon').fill(code);
    }
    await btn(page, /Review total/).click();
    await page.route('**/api/payments/stripe/create-intent', r =>
      journey
        ? r.fulfill({
            json: {
              success: true,
              data: { clientSecret: 'pi_test_secret_fixture' },
            },
          })
        : r.fulfill({ status: 503, json: { success: false } }),
    );
    const order = page.waitForResponse(
      r => r.url() === base + '/api/orders' && r.status() === 201,
    );
    await btn(page, /Confirm and continue/).click({ clickCount: 2 });
    const created = await order;
    const { data } = await created.json();
    if (journey) {
      assert.deepEqual(
        [
          Number(data.subtotal),
          Number(data.discountAmount),
          Number(data.totalAmount),
        ],
        [140, 40, 100],
      );
      const second = await ctx.newPage();
      await go(second, '/cart');
      const replay = async tab =>
        tab.evaluate(async body => {
          const response = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
          });
          return [response.status, (await response.json()).data?.id];
        }, created.request().postData());
      assert.deepEqual(await Promise.all([replay(page), replay(second)]), [
        [200, data.id],
        [200, data.id],
      ]);
      await second.close();
      assert.equal(await prisma.order.count({ where: { user: { email } } }), 1);
      await prisma.address.updateMany({
        where: { user: { email } },
        data: { addressLine1: 'Changed after checkout' },
      });
    }
    const lines = await prisma.orderItem.findMany({
      where: { orderId: data.id },
      orderBy: { unitPrice: 'asc' },
    });
    assert.deepEqual(
      lines.map(l => [
        l.productSnapshot.sku,
        l.productSnapshot.image,
        Number(l.unitPrice),
        l.reservedUnits,
      ]),
      variants.map((v, i) => [
        v.sku,
        product.images[i].url,
        Number(v.price),
        journey && !i ? 2 : 1,
      ]),
    );
    if (journey) {
      assert.equal(lines[0].productSnapshot.name, 'Writing desk');
      assert.equal(lines[0].productSnapshot.variant.name, 'Ocean blue');
      assert.equal(
        lines[0].productSnapshot.variant.attributes[0].value,
        'Azure',
      );
      assert.equal(lines[1].productSnapshot.variant.name, 'Sand');
      await prisma.catalogTranslation.updateMany({
        where: { resource: 'product:' + product.id, locale: 'en-US' },
        data: { text: 'Replacement name' },
      });
      const account = await ctx.newPage();
      const choices = async () => (await ctx.cookies()).filter(c=>/^(locale|shopping)(-|$)/.test(c.name)).map(c=>[c.name,c.value]).sort();
      const beforePrefetch = await choices();
      for(const path of ['/zh-CN', '/zh-CN/products', '/zh-CN/products/'+product.id]) {
        const prefetched = await ctx.request.get(path,{headers:{'next-router-prefetch':'1',purpose:'prefetch'}});
        assert.equal(prefetched.status(),200);
      }
      assert.deepEqual(await choices(),beforePrefetch);
      await go(account, '/account/settings');
      await account.getByRole('tab', { name: 'Preferences' }).press('Enter');
      const field = account.getByLabel('Order message language');
      await field.waitFor();
      assert.equal(await field.inputValue(), '');
      const patch = account.waitForResponse(
        r =>
          r.url().endsWith('/api/user/profile') &&
          r.request().method() === 'PATCH',
      );
      await field.selectOption('zh-CN');
      assert.equal((await patch).status(), 200);
      await go(account, '/account/orders/' + data.id);
      await account
        .locator('main')
        .getByText('Writing desk', { exact: true })
        .first()
        .waitFor();
      await account
        .locator('main')
        .getByText(/Ocean blue.*Azure/)
        .waitFor();
      assert.doesNotMatch(
        await account.locator('main').innerText(),
        /Replacement name/,
      );
      await account.close();
    }
    const picking = await ctx.newPage();
    await go(picking, '/admin/orders/' + data.id);
    for (const v of variants)
      await picking.getByText(new RegExp(v.sku)).first().waitFor();
    await picking.close();
    console.log(
      'keyboard → two SKUs, images, prices 40/60 and holds verified in cart, order and picking',
    );
    if (funnel) {
      const {
        reconcileStripePayment,
      } = require('../../src/lib/payments/apply-stripe-transition');
      const kinds = async () => (await events()).map(e => e.kind).sort();
      const expected = [
        'add',
        'add',
        'checkout',
        'detail',
        'exposure',
        'quote',
        'variant',
        'variant',
      ];
      if (journey) expected.unshift('add');
      assert.deepEqual(await kinds(), expected);
      for (const e of await events())
        assert.equal(
          [e.currency, e.market, e.device].join(':'),
          ['checkout', 'quote'].includes(e.kind)
            ? 'USD:US:desktop'
            : 'USD:GLOBAL:desktop',
        );
      const orderId = data.id,
        paymentIntentId = randomUUID();
      await prisma.payment.create({
        data: {
          orderId,
          provider: 'stripe',
          providerTransactionId: paymentIntentId,
          paymentMethod: 'CREDIT_CARD',
          amount: 100,
          currency: 'USD',
        },
      });
      const simulate = stripeStatus =>
        reconcileStripePayment({
          paymentIntentId,
          eventType: 'payment_intent.' + stripeStatus,
          stripeStatus,
          stripeCurrency: 'usd',
          receivedMinor: stripeStatus === 'succeeded' ? 10000 : 0,
          stripeAmountInMinorUnits: 10000,
        });
      const early = journey && process.env.YOYO_EARLY_PAID === '1';
      const result = '/checkout/success?orderId=' + orderId;
      if (journey) {
        const pay = page
          .locator('main')
          .getByRole('button', { name: 'Pay $100.00' });
        await pay.click();
        await page.getByText('Fixture decline').first().waitFor();
        await require('./offline-sdk.cjs').checkKey(page);
        assert.equal(
          await page.evaluate(() => window.returnPath),
          base + result,
        );
        await simulate('requires_payment_method');
        assert.equal(
          (
            await prisma.couponRedemption.findUniqueOrThrow({
              where: { orderId },
            })
          ).status,
          'HELD',
        );
        await simulate('processing');
        if (early)
          assert.equal((await simulate('succeeded')).firstApplied, true);
        await pay.press('Enter');
        await page.waitForURL(base + result);
      } else {
        await simulate('processing');
        await go(page, result);
      }
      if (!early) {
        await page
          .locator('main')
          .getByText('Checking payment status')
          .waitFor();
        assert.deepEqual(await kinds(), expected);
      } else {
        await page
          .locator('main')
          .getByText(data.orderNumber, { exact: false })
          .waitFor();
      }
      for (const applied of early ? [false] : [true, false])
        assert.equal((await simulate('succeeded')).firstApplied, applied);
      console.log(
        'settlement relative to browser return:',
        early ? 'before' : 'after',
      );
      const saved = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
      });
      for (let i = 0; i < 2; i++) {
        await go(page, result);
        await page
          .locator('main')
          .getByText(saved.orderNumber, { exact: false })
          .waitFor();
      }
      if (journey)
        await require('./order-journey.cjs')({
          prisma,
          page,
          go,
          saved,
          variants,
          product,
        });
      const refund = require('./offline-refund.cjs')(orderId, saved.userId);
      const first = await refund(20);
      assert.equal(first.refundedAmount, 2000);
      const second = await refund(20);
      assert.equal(second.refundedAmount, 4000);
      assert.notEqual(first.operationId, second.operationId);
      if (journey) {
        const again = await ctx.request.post(
          `/api/admin/orders/${orderId}/refund`,
          { data: { operationId: first.operationId, amount: 20 } },
        );
        assert.equal(again.status(), 200);
        const balance = (await again.json()).data;
        assert.deepEqual(
          [balance.refundedAmount, balance.available, balance.inFlight],
          [4000, 6000, 0],
        );
        await go(page, '/admin/analytics');
        await page
          .getByRole('region', { name: '原币核对' })
          .getByText('$60.00', { exact: true })
          .waitFor();
        await go(page, result);
      }
      for (
        let i = 0;
        i < 60 && (await kinds()).length < expected.length + 3;
        i++
      )
        await page.waitForTimeout(50);
      assert.deepEqual(
        await kinds(),
        expected.concat('purchase', 'refund', 'refund').sort(),
      );
      assert(!JSON.stringify(await events()).includes(email));
      const summary = await ctx.request.get(
        `/api/shopping-events?from=${new Date(Date.now() - 60000).toISOString()}&to=${new Date(Date.now() + 1000).toISOString()}`,
      );
      assert.equal(summary.status(), 200);
      const report = await summary.json();
      assert.equal(
        report.groups.find(g => g.market === 'US').completionRate,
        1,
      );
      assert.equal(report.groups.find(g => g.market === 'GLOBAL').addRate, 1);
      assert(!JSON.stringify(report).includes(visitId));
      if (journey) {
        const final = await refund();
        assert.deepEqual(
          [final.refundedAmount, final.available, final.fullyRefunded],
          [10000, 0, true],
        );
        assert.equal(saved.transactionLocale, 'en-US');
        const messages = await prisma.userNotification.findMany({
          where: { userId: saved.userId, link: '/account/orders/' + orderId },
        });
        assert.deepEqual(
          messages.map(m => m.title).sort(),
          ['支付成功', '订单已发货', '退款成功', '退款成功', '退款成功'].sort(),
        );
        for (const m of messages) {
          assert.equal(m.messageLocale, 'zh-CN');
          assert(m.message.includes(saved.orderNumber));
          if (m.category !== 'ORDER_SHIPPED')
            assert.equal(m.emailState, 'FAILED');
        }
        const account = await ctx.newPage();
        await account.setViewportSize({ width: 390, height: 844 });
        await go(account, '/account/notifications');
        const inbox = account.locator('main');
        await inbox
          .getByRole('button', { name: '支付成功', exact: true })
          .waitFor();
        assert.equal(
          await inbox
            .getByRole('button', { name: '退款成功', exact: true })
            .count(),
          3,
        );
        await inbox
          .getByRole('button', { name: '订单已发货', exact: true })
          .press('Enter');
        await account.waitForURL('**/account/orders/' + orderId);
        await inbox
          .getByText('Writing desk', { exact: true })
          .first()
          .waitFor();
        await go(account, '/admin/orders/' + orderId);
        const retry = account.waitForResponse(
          r =>
            r.request().method() === 'PUT' &&
            r.url().endsWith('/api/admin/orders/' + orderId),
        );
        await account
          .getByRole('button', { name: '重试邮件' })
          .first()
          .press('Enter');
        assert.equal((await (await retry).json()).data.notification, 'FAILED');
        assert.equal(
          await prisma.userNotification.count({
            where: { userId: saved.userId, link: '/account/orders/' + orderId },
          }),
          5,
        );
        await account.close();
        console.log(
          'Receipt language separate from UI, five unique messages, frozen product and safe mail retry OK',
        );
        const paid = await prisma.payment.findMany({
          where: { orderId },
          include: { refunds: true },
        });
        assert.equal(paid.length, 1);
        assert.equal(paid[0].status, 'REFUNDED');
        assert.deepEqual(
          paid[0].refunds.map(r => Number(r.amountMinor)).sort((a, b) => a - b),
          [2000, 2000, 6000],
        );
        assert.equal(
          new Set(paid[0].refunds.map(r => r.providerRefundId)).size,
          3,
        );
        for (
          let i = 0;
          i < 60 && (await kinds()).length < expected.length + 4;
          i++
        )
          await page.waitForTimeout(50);
        assert.deepEqual(
          await kinds(),
          expected.concat('purchase', 'refund', 'refund', 'refund').sort(),
        );
        console.log(
          'USD 140 - 40 = 100; repeat order across two tabs; refunds 20 + 20 + 60; no remaining balance',
        );
      }
      const erased = page.waitForResponse(
        r =>
          r.url() === base + '/api/shopping-events' &&
          r.request().method() === 'DELETE',
      );
      await btn(page, /Stop analytics/).click();
      assert.equal((await erased).status(), 204);
      await btn(page, /Allow anonymous shopping/).waitFor();
      assert.equal((await events()).length, 0);
      console.log(
        'consent → failed add excluded → 2 SKUs → quote → processing → paid/reload ×2 → refunds 2 × 20 → erased',
      );
      if (journey) await require('./market-checkout.cjs')(prisma, base);
      await require('../../src/lib/prisma').prisma.$disconnect();
    }
    const mobile = await (await context(true)).newPage();
    await go(mobile, '/zh-CN');
    await go(mobile, `/zh-CN/products/${product.slug}`);
    await btn(mobile, /Sand/).tap();
    await mobile.getByText(new RegExp(variants[1].sku)).first().waitFor();
    await mobile.locator('footer').first().scrollIntoViewIfNeeded();
    await mobile
      .locator('div.fixed.bottom-0')
      .getByRole('button', { name: /加入购物车/ })
      .waitFor();
    const before = await mobile.evaluate(
      () =>
        performance
          .getEntriesByType('resource')
          .filter(r => r.name.endsWith('/realtime')).length,
    );
    await mobile.evaluate(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await prisma.productVariant.update({
      where: { id: variants[1].id },
      data: { isActive: false },
    });
    await mobile.waitForTimeout(31000);
    assert.equal(
      await mobile.evaluate(
        () =>
          performance
            .getEntriesByType('resource')
            .filter(r => r.name.endsWith('/realtime')).length,
      ),
      before,
    );
    await mobile.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await mobile.getByText('所选规格已不可购买，请重新选择。').waitFor();
    assert.equal(await btn(mobile, /^加入购物车$/).isEnabled(), false);
    console.log(
      '390px Chinese touch, sticky bar, simulated hidden tab no requests in 31s, resume invalidation OK',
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
