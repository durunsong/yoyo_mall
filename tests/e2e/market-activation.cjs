const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
async function policy(api, locale, slug, paragraphs) {
  const url = '/api/admin/service-releases';
  const read = await api.get(`${url}?locale=${locale}&slug=${slug}`);
  assert.equal(read.status(), 200);
  const { revision, binding, original } = await read.json();
  const put = async data => {
    const res = await api.put(url, { data: { ...data, locale, slug } });
    assert.equal(res.status(), 200, await res.text());
    return res.json();
  };
  const saved = await put({
    action: 'save',
    revision,
    binding,
    paragraphs: paragraphs ?? original.map(line => '確認済み ' + line),
  });
  await put({
    action: 'approve',
    revision: saved.revision,
    source: 'test-only-review',
  });
}
async function preview(page, button, label = 'Check preview') {
  const done = page.waitForResponse(
    r =>
      r.url().endsWith('/api/admin/sales-markets') &&
      r.request().method() === 'PUT',
  );
  await button(label).press('Enter');
  const r = await done;
  assert.equal(r.status(), 200, await r.text());
  assert.match(r.headers()['cache-control'], /no-store/);
  return r.json();
}
async function prepare(
  db,
  staff,
  buyer,
  productId,
  { button, current, region, write },
) {
  const ja = 'ja-JP';
  const api = staff.request;
  const check = () => preview(staff, button);
  const market = await current('JP');
  const request = {
    id: market.id,
    revision: market.salesRevision,
    action: 'publish',
  };
  const put = async (client, data, status) => {
    const r = await client.put('/api/admin/sales-markets', { data });
    assert.equal(r.status(), status, await r.text());
  };
  await put(api, request, 400);
  await put(buyer.request, { ...request, action: 'preview' }, 403);
  const before = await db.translationTask.count();
  const original = await db.languagePackHead.delete({ where: { locale: ja } });
  await db.marketConfig.update({
    where: { id: market.id },
    data: { taxRate: null },
  });
  let report = await check();
  assert(!report.ready);
  for (const reason of ['Pack', 'Fees', 'shipping', 'product:', 'category:'])
    assert(
      report.issues.some(
        i =>
          i.blocking &&
          i.reason.includes(reason) &&
          i.href.startsWith('/admin/'),
      ),
      reason,
    );
  await region.getByText(/Pack /).first().waitFor();
  assert(await button('Publish market').isDisabled());
  await db.languagePackHead.create({ data: original });
  await db.marketConfig.update({
    where: { id: market.id },
    data: { taxRate: 0 },
  });
  for (const slug of ['shipping', 'returns', 'privacy', 'terms'])
    await policy(api, ja, slug);
  const p = await db.product.findUniqueOrThrow({
    where: { id: productId },
    include: { category: true },
  });
  const missing = await db.product.create({
    data: {
      status: 'PUBLISHED',
      categoryId: p.categoryId,
      price: 30,
      name: 'Missing',
      sku: 'missing-item',
      slug: 'missing-item',
    },
  });
  for (const [resource, name, text] of [
    ['product:' + p.id, p.name, '日本の試験商品'],
    ['category:' + p.categoryId, p.category.name, 'カタログ'],
  ])
    await db.catalogTranslation.create({
      data: {
        resource,
        field: 'name',
        text,
        locale: ja,
        published: true,
        sourceVersion: createHash('sha256')
          .update(JSON.stringify(['en-US', name]))
          .digest('hex'),
      },
    });
  report = await check();
  assert(
    report.issues.some(i => i.blocking && i.reason.includes('missing-item')),
  );
  await region
    .getByLabel(/Blocked product IDs/)
    .fill(missing.id + ', unknown-id');
  await write(button('Save market draft'));
  assert(
    (await check()).issues.some(
      i => i.blocking && i.reason.includes('unknown-id'),
    ),
  );
  await region.getByLabel(/Blocked product IDs/).fill(missing.id);
  await write(button('Save market draft'));
  report = await check();
  assert(report.ready, JSON.stringify(report.issues.filter(i => i.blocking)));
  assert(report.summaries[0].translated < report.summaries[0].total);
  assert(report.prices.some(x => x.includes('JPY 1599')));
  await region
    .getByText(/日本の試験商品/)
    .first()
    .waitFor();
  assert.equal(market.active, false);
  const confirm = {
    ...request,
    revision: (await current('JP')).salesRevision,
    digest: report.digest,
  };
  await put(buyer.request, confirm, 403);
  await db.shippingZone.update({
    where: { code: 'JP' },
    data: { enabled: false },
  });
  await put(api, confirm, 409);
  assert(!(await check()).ready);
  assert(!(await current('JP')).active);
  await db.shippingZone.update({
    where: { code: 'JP' },
    data: { enabled: true },
  });
  confirm.digest = (await check()).digest;
  await write(button('Publish market'));
  await put(api, confirm, 200);
  assert.equal(
    await db.marketChange.count({
      where: { marketId: market.id, action: 'publish' },
    }),
    1,
  );
  assert.equal(await db.translationTask.count(), before);
  const denied = await buyer.request.post('/api/orders/estimate', {
    data: {
      country: 'JP',
      currency: 'JPY',
      items: [{ productId: missing.id, quantity: 1 }],
    },
  });
  assert.equal(denied.status(), 400);
  const allowed = await buyer.request.post('/api/orders/estimate', {
    data: {
      country: 'JP',
      currency: 'JPY',
      items: [{ productId, quantity: 1 }],
    },
  });
  assert.equal((await allowed.json()).estimate.total, 1599);
  console.log(
    'F2: missing pack, pricing, tax, policy, identity, exclude SKU, fallback count, replay, stale lane, permissions, JP 1599 OK',
  );
}
module.exports = { prepare, preview, policy };
