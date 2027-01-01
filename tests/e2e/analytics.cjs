const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_analytics_test');
assert.equal(process.env.YOYO_ANALYTICS_TEST, '1');
const prisma = createPrisma();
require('./admin-session.cjs')(
  prisma,
  'http://127.0.0.1:35025',
  async ({ email, a, id, ctx, login, localOnly }) => {
    const key = randomUUID();
    const now = new Date();
    const order = await prisma.order.create({
      data: {
        orderNumber: key,
        user: { connect: { email } },
        status: 'CONFIRMED',
        subtotal: 100,
        totalAmount: 100,
        items: {
          create: {
            productId: id,
            quantity: 2,
            productSnapshot: { name: 'Report Frame' },
            unitPrice: 50,
            totalPrice: 100,
          },
        },
        payments: {
          create: {
            amount: 100,
            currency: 'USD',
            provider: 'stripe',
            providerTransactionId: key,
            paymentMethod: 'CREDIT_CARD',
            receivedMinor: 10000,
            status: 'COMPLETED',
            paidAt: now,
            refunds: {
              create: [2000, 1000].map(amountMinor => ({
                id: randomUUID(),
                reason: 'fixture',
                requestedBy: 'test',
                fullBalance: false,
                currency: 'USD',
                amountMinor,
                state: amountMinor === 2000 ? 'SUCCEEDED' : 'PENDING',
                succeededAt: amountMinor === 2000 ? now : null,
              })),
            },
          },
        },
      },
    });
    await ctx.addCookies([
      { name: 'locale', value: 'zh-CN', url: new URL(a.url()).origin },
    ]);
    const go = path => a.goto(path, { waitUntil: 'domcontentloaded' });
    await a.route('**/api/admin/analytics?*', r => r.abort(), { times: 1 });
    await go('/admin/dashboard');
    await a.getByText('重新加载', { exact: true }).click();
    for (const page of ['dashboard', 'analytics']) {
      if (page === 'analytics') await go('/admin/analytics');
      const panel = a.getByRole('region', { name: '原币核对' });
      await panel.getByRole('heading', { name: 'USD', exact: true }).waitFor();
      const data = await prisma.payment.findMany({
        where: {
          providerTransactionId: { not: null },
          currency: 'USD',
          amount: 100,
          order: { user: { role: 'ADMIN' }, status: 'CONFIRMED' },
          paidAt: { gt: new Date(Date.now() - 7 * 86400000) },
        },
      });
      const count = data.length;
      await panel
        .getByText(
          '$' +
            (80 * count).toLocaleString('en-US', { minimumFractionDigits: 2 }),
          { exact: true },
        )
        .waitFor();
      await panel.getByText('有效销量与流水明细').first().click();
      await panel
        .locator('a[href="/admin/orders/' + order.id + '"]')
        .first()
        .waitFor();
    }
    await require('./admin-recovery.cjs')(a, order.id);
    await require('./admin-content.cjs')(a, order.id);
    await require('./admin-navigation.cjs')({
      prisma,
      email,
      a,
      ctx,
      login,
      localOnly,
      order,
    });
    console.log(
      'dashboard retry and analytics: USD 100 - 20, pending 10 excluded, detail trace verified',
    );
  },
)
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
