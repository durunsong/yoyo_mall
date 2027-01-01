const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_fulfillment_test');
assert.equal(process.env.YOYO_FULFILLMENT_TEST, '1');
const prisma = createPrisma();
require('./admin-session.cjs')(
  prisma,
  'http://127.0.0.1:35024',
  async ({ email, a, id, ctx, login, localOnly }) => {
    const key = randomUUID();
    const order = await prisma.order.create({
      data: {
        orderNumber: key,
        user: { connect: { email } },
        status: 'CONFIRMED',
        laneSnapshot: {
          name: 'Priority',
          code: 'P',
          carrierCodes: ['UPS', 'USPS'],
          deliveryMinDays: 2,
          deliveryMaxDays: 3,
          base: 0,
          byWeight: 0,
          fuel: 0,
          currency: 'USD',
        },
        transactionLocale: 'en-US',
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
    const disablePreference = await require('./localized-notice.cjs')(prisma, a);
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
    await a.getByLabel('承运商').selectOption('UPS');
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
    const api = '/api/admin/orders/' + order.id;
    const checkHistory = await disablePreference(order);
    const shipment = await prisma.shipment.findFirstOrThrow({
      where: { orderId: order.id },
    });
    const progress = async stage => {
      await a.getByLabel('人工物流进度').selectOption(stage);
      const sent = a.waitForRequest(r => r.method() === 'PUT');
      await execute('登记进度');
      const input = (await sent).postDataJSON();
      await a.locator('time[datetime="' + input.occurredAt + '"]').waitFor();
      return input;
    };
    const transit = await progress('IN_TRANSIT');
    const delayed = await progress('DELAYED');
    const update = data => ctx.request.put(api, { data });
    assert.equal((await update(delayed)).status(), 200);
    await a.getByLabel('人工物流进度').selectOption('DELIVERED');
    await a.getByLabel('操作依据').fill('received');
    await act('登记进度');
    await a.route('**' + api, r => r.abort(), { times: 1 });
    await act('确认执行：登记进度');
    await a.getByText(/结果待核对/).waitFor();
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .status,
      'SHIPPED',
    );
    await act('确认执行：登记进度');
    await a.getByTestId('shipment-events').locator('time').nth(2).waitFor();
    const late = {
      ...transit,
      operationId: randomUUID(),
      occurredAt: shipment.shippedAt.toISOString(),
    };
    assert.equal((await update(late)).status(), 200);
    assert.equal(
      await prisma.shipmentEvent.count({
        where: { shipmentId: shipment.id, applied: false },
      }),
      1,
    );
    assert.equal(
      await prisma.userNotification.count({
        where: { link: '/account/orders/' + order.id },
      }),
      4,
    );
    const stranger = await ctx
      .browser()
      .newContext({ baseURL: 'http://127.0.0.1:35024' });
    await stranger.route('**/*', localOnly);
    await login(await stranger.newPage(), stranger);
    assert.equal(
      (await stranger.request.get('/api/orders/' + order.id)).status(),
      404,
    );
    assert.equal(
      (await stranger.request.put(api, { data: transit })).status(),
      403,
    );
    await stranger.close();
    await go('/account/notifications');
    await checkHistory();
    await a
      .getByRole('button', { name: 'Delivery delayed', exact: true })
      .press('Enter');
    await a.waitForURL('**/account/orders/' + order.id);
    for (const locale of ['en-US', 'zh-CN']) {
      await a.setViewportSize({
        width: locale === 'en-US' ? 1280 : 390,
        height: 844,
      });
      await go('/' + locale);
      await go('/account/orders/' + order.id);
      await a.getByText('UPS · TRACK-' + key).waitFor();
      const timeline = a.getByTestId('shipment-events');
      assert.equal(await timeline.locator('time').count(), 3);
      await timeline
        .getByText(
          locale === 'en-US'
            ? /Delivery delayed · Manual update/
            : /配送延误 · 人工更新/,
        )
        .waitFor();
      assert.equal(
        await timeline.locator('time').nth(1).getAttribute('datetime'),
        delayed.occurredAt,
      );
      const target = 'https://www.ups.com/track?tracknum=TRACK-' + key;
      assert.equal(await timeline.locator('a').getAttribute('href'), target);
      const requested = ctx.waitForEvent('request', r => r.url() === target);
      await timeline.locator('a').press('Enter');
      await requested;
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
    await prisma.shipment.create({
      data: {
        orderId: historical.id,
        carrier: 'Legacy',
        trackingNumber: 'OLD-9',
        status: 'SHIPPED',
      },
    });
    await a.reload();
    await a.getByText('Legacy · OLD-9').waitFor();
    assert.equal(await a.getByTestId('shipment-events').count(), 0);
    console.log(
      'UPS frozen route, transit, delay, blocked transport, retry, late event, four messages, other buyer denied, original manual shipment',
    );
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
