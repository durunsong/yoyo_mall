const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

// Continue the exact order built by variant-selection. No pre-made fulfillment or review.
module.exports = async function fulfill({
  prisma,
  page,
  go,
  saved,
  variants,
  product,
}) {
  const orderId = saved.id;
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { couponRedemption: { include: { coupon: true } }, items: true },
  });
  assert.equal(
    await prisma.cartMerge.count({ where: { userId: saved.userId } }),
    1,
  );
  assert.equal(order.couponRedemption.coupon.usageCount, 1);
  assert.equal(order.couponRedemption.status, 'REDEEMED');
  assert.equal(order.shippingAddressSnapshot.addressLine1, 'Street');
  assert(order.items.every(line => line.reservationStatus === 'COMMITTED'));
  assert.equal(
    await prisma.cartItem.count({ where: { userId: saved.userId } }),
    0,
  );
  for (const [i, v] of variants.entries()) {
    const stock = await prisma.inventory.findUniqueOrThrow({
      where: { variantId: v.id },
    });
    assert.deepEqual([stock.quantity, stock.reservedQuantity], [i + 1, 0]);
  }
  const tracking = 'TEST-' + randomUUID();
  await go(page, '/admin/orders/' + orderId);
  const click = name =>
    page
      .locator('#fulfillment')
      .getByRole('button', { name, exact: true })
      .press('Enter');
  for (const action of ['开始备货', '登记发货', '确认送达']) {
    await page
      .locator('#fulfillment')
      .getByRole('button', { name: action, exact: true })
      .waitFor();
    if (action === '登记发货') {
      await page.getByLabel('承运商').fill('Test Express');
      await page.getByLabel('跟踪号').fill(tracking);
    }
    await page.getByLabel('操作依据').fill('local fixture');
    await click(action);
    const response = page.waitForResponse(
      r =>
        r.request().method() === 'PUT' &&
        r.url().endsWith('/api/admin/orders/' + orderId),
    );
    await click('确认执行：' + action);
    assert.equal((await response).status(), 200);
  }
  assert.equal(
    await prisma.shipment.count({ where: { orderId, status: 'DELIVERED' } }),
    1,
  );
  await go(page, '/account/orders/' + orderId);
  await page.getByText('Test Express · ' + tracking).waitFor();
  await go(page, '/account/orders');
  await page
    .locator(`a[href="/products/${product.id}?tab=reviews#reviews"]`)
    .first()
    .press('Enter');
  const write = { name: 'Write a review', exact: true };
  await page.getByRole('button', write).press('Enter');
  await page.locator('#review-content').fill(tracking);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '4 ★' }).press('Enter');
  await dialog.getByRole('button', write).press('Enter');
  await page.locator('#reviews').getByText(tracking).waitFor();
  assert.equal(
    await prisma.review.count({ where: { productId: product.id, rating: 4 } }),
    1,
  );
  console.log(
    'same order: redeemed once, stock 1/2, clean cart, prepare → ship → deliver → verified first review',
  );
};
