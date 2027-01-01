const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_returns_test');
assert.equal(process.env.YOYO_RETURNS_TEST, '1');
const db = createPrisma();
const base = 'http://127.0.0.1:35031';
require('tsx/cjs');
assert(!process.env.STRIPE_SECRET_KEY);
process.env.STRIPE_SECRET_KEY = 'offline-fixture';
const { stripe } = require('../../src/lib/stripe');
delete process.env.STRIPE_SECRET_KEY;
const {
  requestRefund,
  reconcileRefund,
} = require('../../src/lib/payments/refund-ledger');
const receipts = [];
stripe.refunds.create = async input => {
  const r = {
    ...input,
    id: randomUUID(),
    currency: 'usd',
    status: 'succeeded',
    created: Math.floor(Date.now() / 1000),
  };
  receipts.push(r);
  if (receipts.length === 1) throw Error('uncertain');
  return r;
};
stripe.refunds.list = async () => ({ data: receipts, has_more: false });
require('./admin-session.cjs')(db, base, async ({ a, id, ctx, email }) => {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const key = randomUUID();
  const order = await db.order.create({
    data: {
      userId: user.id,
      orderNumber: key,
      status: 'DELIVERED',
      subtotal: 100,
      totalAmount: 100,
      items: {
        create: {
          quantity: 2,
          productId: id,
          unitPrice: 50,
          totalPrice: 100,
          productSnapshot: { name: 'Chair' },
        },
      },
      payments: {
        create: {
          amount: 100,
          receivedMinor: 10000,
          currency: 'USD',
          provider: 'stripe',
          providerTransactionId: key,
          paymentMethod: 'CREDIT_CARD',
          status: 'COMPLETED',
          paidAt: new Date(),
        },
      },
    },
    include: { items: true },
  });
  const p = await ctx.newPage();
  await p.setViewportSize({ width: 390, height: 844 });
  const path = '/account/orders/' + order.id;
  await p.goto(path);
  await p.getByTestId('returns').locator('a[href="/contact"]').waitFor();
  await db.serviceRelease.create({
    data: {
      scope: 'store',
      slug: 'returns',
      locale: 'en-US',
      approved: ['Fixture conditions', 'Fixture process'],
      publishedVersion: 1,
      revision: 2,
      source: 'test',
    },
  });
  await p.goto('/returns');
  await p.getByText('Fixture conditions').first().waitFor();
  await p.goto(path);
  const cases = p.getByTestId('returns');
  const admin = a.getByTestId('returns');
  const apply = async kind => {
    await cases.locator('[name=kind]').selectOption(kind);
    await cases.locator('[name=reason]').fill('Fixture reason');
    const request = p.waitForResponse(
      r => r.url().endsWith('/returns') && r.request().method() === 'POST',
    );
    await cases.getByText('Submit request').press('Enter');
    const answer = await request;
    assert.equal(answer.status(), 201);
    await cases.getByText(/Under review/).waitFor();
    return (await answer.json()).id;
  };
  const review = async (label, note) => {
    await admin.locator('[name=note]').fill(note);
    const r = a.waitForResponse(
      r => r.url().endsWith('/returns') && r.request().method() === 'PUT',
    );
    await admin.getByText(label, { exact: true }).press('Enter');
    assert.equal((await r).status(), 200);
    await admin.getByText(note, { exact: false }).first().waitFor();
  };
  const manage = () => a.goto('/admin/orders/' + order.id);
  const claim = await apply('RETURN');
  await manage();
  await review('同意申请', 'Return with label');
  await review('登记已收退件', 'Postal RT-001');
  await review('记录处置', 'Quarantine');
  await p.reload();
  await cases.getByText(/Disposition recorded/).waitFor();
  await apply('EXCHANGE');
  await manage();
  await review('拒绝申请', 'Wrong option');
  await p.reload();
  await cases.getByText(/Declined/).waitFor();
  await apply('EXCHANGE');
  await manage();
  await review('同意申请', 'Exchange reviewed');
  await review('登记已收退件', 'Postal RT-002');
  await review('记录处置', 'Inspect separately');
  assert.equal(await db.refundOperation.count(), 0);
  assert.equal(await db.order.count(), 1);
  const endpoint = '/api/admin/orders/' + order.id + '/refund';
  const calls = [];
  await a.route('**' + endpoint, async r => {
    const data = r.request().postDataJSON();
    calls.push(data);
    assert.equal(data.returnId, claim);
    const result = await requestRefund(order.id, user.id, {
      ...data,
      reason: 'requested_by_customer',
    });
    await r.fulfill({
      status: result.state === 'PENDING' ? 202 : 200,
      json: { success: true, data: result },
    });
  });
  const refund = async amount => {
    await a.getByLabel('关联退货').selectOption(claim);
    await a.getByLabel('退款金额 USD').fill(String(amount));
    await a.getByText('核对退款', { exact: true }).click();
    await a.getByText(`确认退款 USD $${amount}.00`, { exact: true }).click();
  };
  await refund(20);
  await a.getByText('在途 USD $20.00').waitFor();
  await assert.rejects(
    requestRefund(order.id, user.id, {
      returnId: claim,
      operationId: randomUUID(),
      reason: 'requested_by_customer',
    }),
  );
  await a.getByText('查询此笔').click();
  await a.getByText('已退 USD $20.00').waitFor();
  assert.equal(calls[0].operationId, calls[1].operationId);
  await reconcileRefund(receipts[0]);
  await db.rateVersion.create({
    data: {
      pair: 'EUR/USD',
      revision: 1,
      base: 'USD',
      target: 'EUR',
      rate: 2,
      source: 'fixture',
      startsAt: new Date(0),
      endsAt: new Date(Date.now() + 86400000),
      adjustment: 0,
      precision: 2,
      rounding: 'HALF_UP',
      reversible: false,
      operator: user.id,
    },
  });
  await refund(80);
  await a.getByText('可退 USD $0.00').waitFor();
  await p.reload();
  await cases.getByText(/Refunded.*80/).waitFor();
  assert.equal(receipts.length, 2);
  assert.equal(
    await db.refundOperation.count({
      where: { returnId: claim, currency: 'USD', state: 'SUCCEEDED' },
    }),
    2,
  );
  assert.equal(
    (await db.inventory.findUniqueOrThrow({ where: { productId: id } }))
      .quantity,
    6,
  );
  assert.equal(await db.orderAction.count({ where: { orderId: order.id } }), 7);
  console.log(
    'Two units, manual → return 1, rejected and accepted exchange, disposition only, pending 20 checked once + 80 after rate change, USD 0 remaining',
  );
}).finally(async () => {
  await db.$disconnect();
  await require('../../src/lib/prisma').prisma.$disconnect();
});
