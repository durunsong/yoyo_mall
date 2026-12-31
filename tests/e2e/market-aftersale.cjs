const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
module.exports = async function afterSale({
  db,
  a,
  p,
  order,
  item,
  adminId,
  click,
}) {
  const orderId = order.id,
    api = '/api/admin/orders/' + orderId;
  const trackingNumber = 'BIRCH-' + randomUUID();
  await a.goto('/admin/orders');
  await require('./list-filters.cjs')(a, /搜索订单号/, true);
  await click(
    a.getByRole('row').filter({ hasText: order.orderNumber }),
    '开始备货',
  );
  const execute = async label => {
    await a.getByLabel('操作依据').fill('fixture');
    await click(a, label);
    const saved = a.waitForResponse(
      r => r.url().endsWith(api) && r.request().method() === 'PUT',
    );
    await click(a, '确认执行：' + label);
    const result = await saved;
    assert.equal(result.status(), 200, await result.text());
    return result.request().postDataJSON();
  };
  await execute('开始备货');
  await a.getByLabel('承运商').selectOption('UPS');
  await a.getByLabel('跟踪号').fill(trackingNumber);
  await execute('登记发货');
  const shipment = await db.shipment.findFirstOrThrow({ where: { orderId } });
  assert.equal(shipment.trackingNumber, trackingNumber);
  for (const stage of ['IN_TRANSIT', 'DELIVERED']) {
    await a.getByLabel('人工物流进度').selectOption(stage);
    const data = await execute('登记进度');
    assert.equal(data.shipmentId, shipment.id);
    await a.locator('time[datetime="' + data.occurredAt + '"]').waitFor();
    assert.equal((await a.request.put(api, { data })).status(), 200);
  }
  const late = {
    action: 'PROGRESS',
    operationId: randomUUID(),
    stage: 'DELAYED',
    reason: 'late',
    shipmentId: shipment.id,
    occurredAt: shipment.shippedAt.toISOString(),
  };
  assert.equal((await a.request.put(api, { data: late })).status(), 200);
  assert.equal(
    (await db.order.findUniqueOrThrow({ where: { id: orderId } })).status,
    'DELIVERED',
  );
  assert.equal(
    await db.shipmentEvent.count({
      where: { shipmentId: shipment.id, applied: true },
    }),
    2,
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('/account/orders/' + orderId);
  await p.getByText(trackingNumber, { exact: false }).first().waitFor();
  const cases = p.getByTestId('returns');
  await cases.locator('[name=kind]').selectOption('RETURN');
  await cases.locator('[name=reason]').fill('Fixture reason');
  const request = p.waitForResponse(
    r => r.url().endsWith('/returns') && r.request().method() === 'POST',
  );
  await cases.getByText('Submit request').press('Enter');
  const response = await request;
  assert.equal(response.status(), 201);
  const { id: returnId } = await response.json();
  const claim = await db.orderReturn.findUniqueOrThrow({
    where: { id: returnId },
  });
  assert.deepEqual([claim.itemId, claim.quantity], [item.id, 1]);
  await a.goto('/admin/orders/' + orderId);
  const review = a.getByTestId('returns');
  for (const [label, note] of [
    ['同意申请', 'Label'],
    ['登记已收退件', 'Postal RT'],
    ['记录处置', 'Quarantine'],
  ]) {
    await review.locator('[name=note]').fill(note);
    const saved = a.waitForResponse(
      r => r.url().endsWith('/returns') && r.request().method() === 'PUT',
    );
    await review.getByText(label, { exact: true }).press('Enter');
    assert.equal((await saved).status(), 200);
    await review.getByText(note, { exact: false }).first().waitFor();
  }
  assert.equal(await db.refundOperation.count(), 0);
  const refund = require('./offline-refund.cjs')(orderId, adminId, 'eur');
  assert.equal((await refund(55, returnId)).refundedAmount, 5500);
  assert.equal((await refund(undefined, returnId)).refundedAmount, 15500);
  const payment = await db.payment.findFirstOrThrow({
    where: { orderId },
    include: { refunds: true },
  });
  assert.equal(payment.currency, 'EUR');
  assert.deepEqual(
    payment.refunds
      .map(r => [r.returnId, r.state, r.currency, Number(r.amountMinor)])
      .sort((a, b) => a[3] - b[3]),
    [5500, 10000].map(amount => [returnId, 'SUCCEEDED', 'EUR', amount]),
  );
  await p.reload();
  await cases.getByText(/Refunded.*100/).waitFor();
  await require('../../src/lib/server/funnel').settlement(orderId);
  await a.goto('/admin/analytics');
  const panel = a.getByTestId('conversion');
  await panel.locator('button').first().press('Enter');
  const report = panel.getByTestId('conversion-results');
  await report.locator('summary').filter({ hasText: 'EUR' }).click();
  await report.locator(`a[href="/admin/orders/${orderId}"]`).first().waitFor();
  await panel.locator('[name=productId]').fill(item.productId);
  await panel.locator('select[name=currency]').selectOption('EUR');
  await panel.locator('select[name=market]').selectOption('US');
  const read = a.waitForResponse(
    r => r.url().includes('conversion=1') && r.url().includes(item.productId),
  );
  await panel.locator('button[type=submit]').click();
  const { data } = await (await read).json();
  const [group] = data.ledger;
  assert.equal(data.groups[0].counts.purchase, 1);
  assert.equal(data.groups[0].counts.refund, 2);
  assert.deepEqual(
    [group.received, group.refunded, group.units, group.orders],
    [15500, 15500, 2, 1],
  );
  assert.deepEqual(
    group.rows.map(r => r.id),
    [orderId, orderId, orderId],
  );
  const { commerce } = (
    await (
      await a.request.get('/api/admin/analytics?reportCurrency=EUR')
    ).json()
  ).data;
  assert.deepEqual(
    [
      commerce.groups[0].currency,
      commerce.groups[0].net,
      commerce.reporting.net,
      commerce.reporting.covered,
    ],
    ['EUR', 0, 0, 3],
  );
  return {
    shipment: shipment.id,
    returnId,
    refunds: payment.refunds.map(r => r.id),
  };
};
