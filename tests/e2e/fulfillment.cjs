const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_fulfillment_test');
assert.equal(process.env.YOYO_FULFILLMENT_TEST, '1');
const prisma = new PrismaClient();
require('./admin-session.cjs')(
  prisma,
  'http://127.0.0.1:35024',
  async ({ email, a, id }) => {
    const key = randomUUID();
    const order = await prisma.order.create({
      data: {
        orderNumber: key,
        user: { connect: { email } },
        status: 'CONFIRMED',
        shippingAddressSnapshot: {
          firstName: 'Test',
          lastName: 'Shop',
          email,
          phone: '2025550100',
          addressLine1: 'Frozen Road',
          city: 'Test',
          state: 'CA',
          postalCode: '90210',
          country: 'US',
        },
        subtotal: 50,
        totalAmount: 50,
        items: {
          create: {
            productId: id,
            quantity: 1,
            productSnapshot: { name: 'Frame' },
            unitPrice: 50,
            totalPrice: 50,
          },
        },
        payments: {
          create: {
            amount: 50,
            currency: 'USD',
            provider: 'stripe',
            providerTransactionId: key,
            paymentMethod: 'CREDIT_CARD',
            receivedMinor: 5000,
            status: 'COMPLETED',
            paidAt: new Date(),
          },
        },
      },
    });
    const go = path => a.goto(path, { waitUntil: 'domcontentloaded' });
    const act = name =>
      a.getByRole('button', { name, exact: true }).press('Enter');
    await go('/admin/orders');
    await a
      .getByRole('row')
      .filter({ hasText: key })
      .getByRole('button', { name: '开始备货' })
      .press('Enter');
    async function execute(label) {
      await a.getByLabel('操作依据').fill('fixture');
      await act(label);
      const saved = a.waitForResponse(r => r.request().method() === 'PUT');
      await act('确认执行：' + label);
      assert.equal((await saved).status(), 200);
    }
    await execute('开始备货');
    await a.getByLabel('承运商').fill('Fixture Carrier');
    await a.getByLabel('跟踪号').fill('TRACK-' + key);
    await execute('登记发货');
    await a.getByText('通知：失败').waitFor();
    const retry = a.waitForResponse(r => r.request().method() === 'PUT');
    await act('重试发货通知');
    assert.equal((await retry).status(), 200);
    await a.getByText('通知：失败').waitFor();
    assert.equal(
      await prisma.shipment.count({ where: { orderId: order.id } }),
      1,
    );
    for (const locale of ['en-US', 'zh-CN']) {
      await go('/' + locale);
      await go('/account/orders/' + order.id);
      await a.getByText('Fixture Carrier · TRACK-' + key).waitFor();
      await a
        .getByText(/暂.*售后联系方式|No verified support channel/)
        .waitFor();
    }
    await a.route('**/api/footer-config', r =>
      r.fulfill({
        json: {
          sections: [],
          socials: [],
          policies: {},
          contacts: [{ id: key, type: 'email', value: 'help@example.invalid' }],
        },
      }),
    );
    await a.reload({ waitUntil: 'domcontentloaded' });
    await a
      .locator('main a[href="mailto:help@example.invalid?subject=' + key + '"]')
      .waitFor();
    const historical = await prisma.order.create({
      data: {
        orderNumber: randomUUID(),
        user: { connect: { email } },
        subtotal: 5,
        totalAmount: 5,
        status: 'SHIPPED',
      },
    });
    await go('/account/orders/' + historical.id);
    await a.getByText('暂无可核实的物流单号').waitFor();
    console.log(
      'admin list → prepare → ship → notice failure + retry; one shipment, bilingual owner tracking and fixture contact',
    );
  },
)
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
