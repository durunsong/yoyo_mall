const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_reserve_test');
assert.equal(process.env.YOYO_RESERVE_TEST, '1');
const prisma = new PrismaClient();
const {
  applyStripePaymentTransition,
} = require('../../src/lib/payments/apply-stripe-transition');
const {
  toStripeMinorUnits,
} = require('../../src/lib/payments/stripe-transition');
async function seed() {
  await prisma.marketConfig.upsert({
    where: { countryCode: 'US' },
    create: { countryCode: 'US', countryName: 'Test', currency: 'USD', taxRate: 0, dutyRate: 0, insuranceRate: 0, quoteTtlSeconds: 300, shippingZones: { create: { code: randomUUID(), name: 'Test', baseFee: 0 } } },
    update: {},
  });
  return Promise.all(
    ['stock', 'preorder', 'digital'].map(name => {
      const key = randomUUID();
      return prisma.product.create({
        data: {
          sku: key,
          slug: key,
          name,
          price: 10,
          currency: 'USD',
          status: 'PUBLISHED',
          trackInventory: name !== 'digital',
          allowOutOfStock: name === 'preorder',
          category: { create: { name: key, slug: key } },
          inventory: { create: { quantity: name === 'stock' ? 2 : 0 } },
        },
        include: { inventory: true },
      });
    }),
  );
}
const base = 'http://127.0.0.1:35007';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ baseURL: base, locale: 'en-US' });
  ctx.setDefaultTimeout(8000);
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    return u.origin === base && !u.pathname.startsWith('/_next/image')
      ? r.continue()
      : r.abort();
  });
  const products = await seed();
  const page = await ctx.newPage();
  const product = '/products/' + products[0].id;
  try {
    const email = `${randomUUID()}@example.invalid`,
      password = randomUUID();
    const register = await ctx.request.post('/api/auth/register', {
      data: { email, name: 'Cart Test', password },
    });
    assert.equal(register.status(), 201);
    await page.goto(product, { waitUntil: 'domcontentloaded' });
    await page
      .getByRole('button', { name: /^Login$|^登录$/ })
      .first()
      .click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    const load = page.waitForResponse(
      r => r.url() === base + '/api/cart' && r.status() === 200,
    );
    await page.locator('form:has(#login-email) button[type=submit]').click();
    await load;
    console.log('local registration + login OK');
    for (const p of products) {
      const add = await ctx.request.post('/api/cart', {
        data: { productId: p.id, quantity: 1 },
      });
      assert.equal(add.ok(), true);
    }
    await page.goto('/cart', { waitUntil: 'domcontentloaded' });
    await page
      .locator('main')
      .getByRole('button', { name: 'Proceed to Checkout' })
      .click();
    await page.waitForURL('**/checkout');
    await page.locator('#country').selectOption('US');
    for (const [key, value] of Object.entries({
      firstName: 'Test',
      lastName: 'Shop',
      email,
      phone: '2025550100',
      address: 'Test Street',
      city: 'Test',
      state: 'CA',
      postalCode: '90210',
    }))
      await page.locator('#' + key).fill(value);
    await page.getByRole('button', { name: 'Review total' }).click();
    await page.getByRole('button', { name: 'Confirm and continue to payment' }).waitFor();
    const result = page.waitForResponse(
      r => r.url() === base + '/api/orders' && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Confirm and continue to payment' }).click();
    const response = await result;
    assert.equal(response.status(), 201);
    const { data: order } = await response.json();
    const where = { orderId: order.id };
    const lines = await prisma.orderItem.findMany({ where });
    assert.deepEqual(lines.map(line => line.reservedUnits).sort(), [0, 0, 1]);
    console.log('real checkout → mixed order, held 1/0/0');
    await prisma.product.update({
      where: { id: products[0].id },
      data: { trackInventory: false },
    });
    await prisma.product.updateMany({
      where: { id: { in: products.slice(1).map(p => p.id) } },
      data: { trackInventory: true, allowOutOfStock: false },
    });
    // No real payment: drive the production transaction with a simulated success.
    const paymentIntentId = randomUUID();
    await prisma.payment.create({
      data: {
        ...where,
        provider: 'stripe',
        providerTransactionId: paymentIntentId,
        paymentMethod: 'CREDIT_CARD',
        amount: order.totalAmount,
        currency: 'USD',
      },
    });
    for (const expected of [true, false]) {
      const transition = await prisma.$transaction(
        tx =>
          applyStripePaymentTransition(tx, {
            paymentIntentId,
            eventType: 'payment_intent.succeeded',
            stripeStatus: 'succeeded',
            stripeCurrency: 'usd',
            receivedMinor: toStripeMinorUnits(Number(order.totalAmount), 'USD'),
            stripeAmountInMinorUnits: toStripeMinorUnits(
              Number(order.totalAmount),
              'USD',
            ),
          }),
        { isolationLevel: 'Serializable' },
      );
      assert.equal(transition.firstApplied, expected);
    }
    const stocks = await Promise.all(
      products.map(p =>
        prisma.inventory.findUniqueOrThrow({ where: { id: p.inventory.id } }),
      ),
    );
    assert.deepEqual(
      stocks.map(i => [i.quantity, i.reservedQuantity]),
      [
        [1, 0],
        [0, 0],
        [0, 0],
      ],
    );
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .status,
      'CONFIRMED',
    );
    console.log(
      'changed flags → simulated success + replay → only original stock deducted once',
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
