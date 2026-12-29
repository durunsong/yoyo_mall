const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_variant_test');
assert.equal(process.env.YOYO_VARIANT_TEST, '1');
const prisma = new PrismaClient();
const base = 'http://127.0.0.1:35013';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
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
      await ctx.route('**/*', r => {
        const url = new URL(r.request().url());
        if (url.origin !== base) return r.abort();
        if (
          url.pathname === '/_next/image' ||
          url.pathname.startsWith('/test-')
        )
          return r.fulfill({ contentType: 'image/png', body: png });
        return r.continue();
      });
      return ctx;
    };
    const ctx = await context(false);
    const page = await ctx.newPage();
    const detail = `/products/${product.id}`;
    const btn = (p, name) => p.getByRole('button', { name }).first();
    const go = async (p, path) => {
      const ready = p.waitForResponse(r =>
        r.url().endsWith('/api/auth/session'),
      );
      await p.goto(path, { waitUntil: 'domcontentloaded' });
      await ready;
    };
    await go(page, '/products?search=' + name);
    const card = page.locator(`main a[href="${detail}"]`).first();
    await card.press('Enter');
    await page.waitForURL(base + detail);
    const add = btn(page, /^Add to Cart$/);
    assert.equal(await add.isEnabled(), false);
    await btn(page, /View image 2/).press('Enter');
    await page
      .getByRole('button', { name: 'View image 2', pressed: true })
      .first()
      .waitFor();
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
    await btn(page, /^Login$/).click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    const ready = page.waitForResponse(r => r.url() === base + '/api/cart');
    await page.locator('form:has(#login-email) button[type=submit]').click();
    await ready;
    assert.equal(
      (await (await ctx.request.get('/api/cart')).json()).data.items.length,
      0,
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
    await go(page, detail);
    for (const [i, v] of variants.entries()) {
      await btn(page, new RegExp(v.name)).press('Enter');
      await page
        .getByRole('button', { name: `View image ${i + 1}`, pressed: true })
        .first()
        .waitFor();
      await page.getByText(new RegExp(v.sku)).first().waitFor();
      await add.press('Enter');
      await page
        .getByRole('dialog')
        .getByText(new RegExp(v.sku))
        .first()
        .waitFor();
      await page.keyboard.press('Escape');
    }
    await go(page, '/cart');
    for (const v of variants)
      await page.locator('main').getByText(new RegExp(v.sku)).waitFor();
    await btn(page, /Proceed to Checkout/).click();
    await page.locator('#phone').waitFor();
    await btn(page, /Review total/).click();
    await page.route('**/api/payments/stripe/create-intent', r =>
      r.fulfill({ status: 503, json: { success: false } }),
    );
    const order = page.waitForResponse(
      r => r.url() === base + '/api/orders' && r.status() === 201,
    );
    await btn(page, /Confirm and continue/).click();
    const { data } = await (await order).json();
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
        1,
      ]),
    );
    await go(page, '/admin/orders/' + data.id);
    for (const v of variants)
      await page.getByText(new RegExp(v.sku)).first().waitFor();
    console.log(
      'keyboard → two SKUs, images, prices 40/60 and holds verified in cart, order and picking',
    );
    const mobile = await (await context(true)).newPage();
    await go(mobile, '/zh-CN');
    await go(mobile, detail);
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
