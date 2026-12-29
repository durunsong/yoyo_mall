const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_refund_test');
assert.equal(process.env.YOYO_REFUND_TEST, '1');
const prisma = new PrismaClient();
async function seed() {
  const key = randomUUID();
  const product = await prisma.product.create({
    data: {
      name: 'A',
      price: 50,
      weight: 0.1,
      sku: key,
      slug: key,
      status: 'PUBLISHED',
      category: { create: { name: key, slug: key } },
      inventory: { create: { quantity: 6, reservedQuantity: 1 } },
    },
  });
  return product.id;
}
const base = 'http://127.0.0.1:35021';
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ baseURL: base, locale: 'en-US' });
  ctx.setDefaultTimeout(8000);
  const localOnly = r => {
    const u = new URL(r.request().url());
    return u.origin === base && !u.pathname.startsWith('/_next/image')
      ? r.continue()
      : r.abort();
  };
  await ctx.route('**/*', localOnly);
  const id = await seed();
  const a = await ctx.newPage();
  const product = '/products/' + id;
  async function login(page, context, admin = false) {
    const email = `${randomUUID()}@example.invalid`;
    const password = randomUUID();
    const registration = await context.request.post('/api/auth/register', {
      data: { email, name: 'Shipping Test', password },
    });
    assert.equal(registration.status(), 201);
    if (admin)
      await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
    await page.goto(product, { waitUntil: 'domcontentloaded' });
    await page
      .getByRole('button', { name: /^Login$|^登录$/ })
      .first()
      .click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    const loaded = page.waitForResponse(
      r => r.url() === base + '/api/cart' && r.status() === 200,
    );
    await page.locator('form:has(#login-email) button[type=submit]').click();
    await loaded;
    return email;
  }
  try {
    const email = await login(a, ctx, true);
    const key = randomUUID();
    const order = await prisma.order.create({
      data: {
        orderNumber: key,
        status: 'CONFIRMED',
        totalAmount: 100,
        subtotal: 100,
        user: { connect: { email } },
        payments: {
          create: {
            provider: 'stripe',
            providerTransactionId: key,
            paymentMethod: 'CREDIT_CARD',
            amount: 100,
            receivedMinor: 10000,
            paidAt: new Date(),
            currency: 'USD',
            status: 'COMPLETED',
          },
        },
      },
      include: { payments: true },
    });
    await a.goto('/admin/orders/' + order.id, {
      waitUntil: 'domcontentloaded',
    });
    const requests = [];
    await a.route('**/refund', async r => {
      const data = r.request().postDataJSON();
      requests.push(data);
      if (requests.length === 1) return r.abort();
      // Local-only transport fixture; do not submit a browser request to a payment provider.
      await prisma.refundOperation.create({
        data: {
          paymentId: order.payments[0].id,
          id: data.operationId,
          reason: 'requested_by_customer',
          requestedBy: 'fixture',
          fullBalance: false,
          currency: 'USD',
          amountMinor: 2000,
        },
      });
      return r.fulfill({
        status: 202,
        json: { success: true, data: { state: 'PENDING' } },
      });
    });
    const click = name => a.getByRole('button', { name, exact: true }).click();
    await a.getByText('可退 USD $100.00').waitFor();
    await a.getByLabel('退款金额 USD').fill('20');
    await click('核对退款');
    assert.equal(requests.length, 0);
    await click('确认退款 USD $20.00');
    await click('同号重试');
    await a.getByText('在途 USD $20.00').waitFor();
    await a.getByText('可退 USD $80.00').waitFor();
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[0], requests[1]);
    assert.equal(requests[0].amount, 20);
    console.log(
      'admin form: USD 100 → confirm 20 → transport failure → same operation retry → pending 20 / available 80',
    );
  } finally {
    await b.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
