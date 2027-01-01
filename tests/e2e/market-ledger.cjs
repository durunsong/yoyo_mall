const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_ledger_test');
assert.equal(process.env.YOYO_LEDGER_TEST, '1');
const db = createPrisma();
const base = 'http://127.0.0.1:35032';
require('tsx/cjs');
const { readFile } = require('node:fs/promises');
require('./admin-session.cjs')(db, base, async ({ a, email, ctx }) => {
  const day = new Date();
  day.setUTCDate(day.getUTCDate() - 2);
  day.setUTCHours(23, 59, 59, 0);
  const after = new Date(+day + 1000);
  const create = async (country, currency) =>
    db.order.create({
      data: {
        user: { connect: { email } },
        orderNumber: randomUUID(),
        status: 'CONFIRMED',
        currency,
        subtotal: 100,
        totalAmount: 100,
        ...(country
          ? {
              market: {
                create: {
                  countryCode: country,
                  countryName: country,
                  currency,
                },
              },
            }
          : {}),
        payments: {
          create: {
            provider: 'stripe',
            providerTransactionId: randomUUID(),
            paymentMethod: 'CREDIT_CARD',
            amount: 100,
            receivedMinor: 10000,
            status: 'COMPLETED',
            currency,
            paidAt: day,
            refunds:
              country === 'US'
                ? {
                    create: [2000, 1000].map(amountMinor => ({
                      id: randomUUID(),
                      reason: 'fixture',
                      requestedBy: 'test',
                      fullBalance: false,
                      amountMinor,
                      currency,
                      state: 'PENDING',
                    })),
                  }
                : undefined,
          },
        },
      },
      include: { payments: { include: { refunds: true } } },
    });
  // Adjacent UTC dates but the same Shanghai event day.
  const usd = await create('US', 'USD');
  await create('DE', 'EUR');
  await create(null, 'GBP');
  const pay = usd.payments[0];
  const refund = pay.refunds.find(r => Number(r.amountMinor) === 2000);
  const receipt = {
    id: 're_' + randomUUID(),
    currency: 'usd',
    payment_intent: pay.providerTransactionId,
    status: 'succeeded',
    amount: 2000,
    metadata: { operationId: refund.id, orderId: usd.id },
  };
  const { reconcileRefund } = require('../../src/lib/payments/refund-ledger');
  await reconcileRefund(receipt, after);
  await reconcileRefund(receipt, after);
  const retail = revision =>
    db.rateVersion.create({
      data: {
        pair: 'EUR/USD',
        revision,
        base: 'USD',
        target: 'EUR',
        rate: revision,
        source: 'test',
        adjustment: 0.05,
        ending: '0.99',
        rounding: 'HALF_UP',
        precision: 2,
        reversible: true,
        startsAt: new Date(0),
        endsAt: new Date(Date.now() + 86400000),
        operator: 'test',
      },
    });
  await retail(1);
  const panel = a.getByTestId('reporting');
  const open = async path => {
    await a.goto(path);
    await panel.getByText('市场流水与报表币折算').click();
    await panel.getByRole('combobox', { name: '报表币' }).selectOption('EUR');
  };
  const run = async () => {
    const r = a.waitForResponse(r => r.url().includes('reportCurrency='));
    await panel.getByText('核对折算', { exact: true }).click();
    return (await (await r).json()).data.commerce.reporting;
  };
  await open('/admin/dashboard');
  const first = await run();
  assert.deepEqual([first.covered, first.total, first.net], [1, 4, 10000]);
  await panel.getByText(/旧单无市场/).waitFor();
  await open('/admin/analytics');
  await panel.getByText('登记已核准的历史汇率').click();
  const field = name => panel.locator(`[name="${name}"]`);
  const publish = async (d, rate, expected = 200) => {
    for (const [k, v] of Object.entries({
      base: 'USD',
      day: d.toISOString().slice(0, 10),
      rate,
      source: 'test-reviewed',
    }))
      await field(k).fill(v);
    await field('approved').check();
    const write = a.waitForResponse(r => r.url().endsWith('/reporting-rates'));
    await panel.getByText('冻结历史率', { exact: true }).click();
    assert.equal((await write).status(), expected);
    await panel.locator('button:enabled').first().waitFor();
  };
  await publish(day, '0.8');
  await panel.getByText(/覆盖 2\/4/).waitFor();
  await publish(after, '0.9');
  await panel.getByText(/覆盖 3\/4/).waitFor();
  await publish(day, '1', 409);
  const report = await run();
  assert.equal(report.net, 16200);
  assert.equal(
    report.groups.find(g => g.currency === 'GBP').uncoveredReceived,
    10000,
  );
  const us = report.groups.filter(g => g.country === 'US');
  assert.deepEqual(
    us.map(g => [g.net, g.coveredNet]),
    [
      [10000, 8000],
      [-2000, -1800],
    ],
  );
  await retail(2);
  assert.deepEqual((await run()).groups, report.groups);
  await panel
    .getByLabel('查看事件日')
    .selectOption(after.toISOString().slice(0, 10));
  await panel.getByText(/覆盖 1\/1/).waitFor();
  await panel.getByText(/原币净收/).click();
  await panel.locator(`a[href="/admin/orders/${usd.id}"]`).waitFor();
  const save = a.waitForEvent('download');
  await panel.getByText('导出当前明细 JSON').click();
  const exported = JSON.parse(
    await readFile(await (await save).path(), 'utf8'),
  );
  assert.deepEqual(exported.groups, [us[1]]);
  assert.equal(exported.net, -1800);
  await panel.getByLabel('事件时区').fill('Asia/Shanghai');
  await panel.getByRole('combobox', { name: '报表币' }).selectOption('USD');
  const changed = await run();
  assert.equal(changed.net, 8000);
  assert.equal(changed.groups.filter(g => g.country === 'US').length, 1);
  assert.equal(
    (await db.order.findUniqueOrThrow({ where: { id: usd.id } })).currency,
    'USD',
  );
  assert.equal(await db.reportingRate.count(), 2);
  assert.equal(
    (await ctx.request.get('/api/admin/analytics?reportCurrency=BAD')).status(),
    400,
  );
  console.log(
    'Ledger US100 - 20 once, pending10 excluded, EUR100, legacy GBP100 missing. Frozen 0.8/0.9 = EUR162; JSON -1800, Shanghai USD80',
  );
}).finally(async () => {
  await db.$disconnect();
  await require('../../src/lib/prisma').prisma.$disconnect();
});
