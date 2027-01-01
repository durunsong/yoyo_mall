const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_cancellation_test');
assert.equal(process.env.YOYO_CANCELLATION_TEST, '1');
const prisma = createPrisma();
require('./admin-session.cjs')(
  prisma,
  'http://127.0.0.1:35023',
  async ({ email, a, id }) => {
    const inventory = await prisma.inventory.findUniqueOrThrow({
      where: { productId: id },
    });
    const order = await prisma.order.create({
      data: {
        orderNumber: randomUUID(),
        user: { connect: { email } },
        totalAmount: 50,
        subtotal: 50,
        items: {
          create: {
            productId: id,
            productSnapshot: { name: 'A' },
            unitPrice: 50,
            totalPrice: 50,
            quantity: 1,
            reservedUnits: 1,
            reservationStatus: 'HELD',
            reservationInventoryId: inventory.id,
          },
        },
      },
    });
    await a.goto('/admin/orders/' + order.id, {
      waitUntil: 'domcontentloaded',
    });
    const response = a.waitForResponse(
      r => r.request().method() === 'PUT' && r.url().endsWith(order.id),
    );
    await a.getByRole('button', { name: '核对并取消订单' }).press('Enter');
    assert.equal((await response).status(), 200);
    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true },
    });
    assert.equal(saved.status, 'CANCELLED');
    assert.equal(saved.items[0].reservationStatus, 'RELEASED');
    assert.equal(
      (
        await prisma.inventory.findUniqueOrThrow({
          where: { id: inventory.id },
        })
      ).reservedQuantity,
      0,
    );
    console.log('admin keyboard cancellation, item and held stock reconciled');
  },
)
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
