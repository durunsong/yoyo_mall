const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const digest = value =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
module.exports = async ({
  prisma: db,
  page,
  get,
  role,
  products: [published, draft, archived],
}) => {
  const endpoint = '/api/admin/translations?locale=en-US';
  const scan = endpoint + '&scope=preparation&kind=product';
  const url = scan + '&id=' + draft.id;
  const response = await get(url);
  if (!role || role === 'CUSTOMER') {
    assert.equal(response.status(), role ? 403 : 401);
    return;
  }
  assert.equal(response.status(), 200);
  assert.match(response.headers()['cache-control'], /no-store/);
  if (role !== 'ADMIN') return;
  const read = async path => {
    const result = await get(path);
    assert.equal(result.status(), 200, path);
    return result.json();
  };
  await page
    .getByRole('button', { name: `编辑商品 ${draft.name}` })
    .first()
    .press('Enter');
  await page.locator('#edit-description').fill('未上架的说明');
  const saved = page.waitForResponse(
    r =>
      r.url().endsWith('/api/products/' + draft.id) &&
      r.request().method() === 'PATCH',
  );
  await page
    .getByRole('button', { name: '更新商品', exact: true })
    .press('Enter');
  assert.equal((await saved).status(), 200);
  assert.equal(
    (await db.product.findUnique({ where: { id: draft.id } })).status,
    'DRAFT',
  );
  const variants = [];
  for (const [index, name] of ['红色', '蓝色'].entries())
    variants.push(
      await db.productVariant.create({
        data: {
          productId: draft.id,
          name,
          sku: 'private-sku-' + index,
          price: 5,
          sortOrder: index,
        },
      }),
    );
  const live = await db.product.update({
    where: { id: published.id },
    data: { description: '材质', shortDesc: '轻巧', metaTitle: '随身' },
  });
  const resource = 'product:' + live.id;
  await db.catalogTranslation.createMany({
    data: ['name', 'description', 'metaTitle'].map(field => ({
      resource,
      locale: 'en-US',
      field,
      text: 'translation ' + field,
      sourceVersion: digest(live[field]),
      published: field !== 'metaTitle',
    })),
  });
  await db.catalogTranslation.create({
    data: {
      resource: 'product:' + draft.id,
      field: 'name',
      text: 'old manual title',
      sourceVersion: '',
      published: true,
      locale: 'en-US',
    },
  });
  const report = await read(endpoint + '&scope=published&kind=product');
  assert.equal(report.total, 4);
  assert.equal(report.complete, 2);
  assert.deepEqual(report.scan.roots, [live.id]);
  const legacy = await read(endpoint);
  assert(!legacy.rows.some(r => r.resource.includes(draft.id)));
  assert.equal(
    legacy.rows.filter(r => r.resource === resource && r.status === 'published')
      .length,
    2,
  );
  const first = await read(url);
  assert.deepEqual(first, await read(url));
  assert.equal(first.rows.length, 4);
  assert.equal(
    first.rows.find(
      f => f.field === 'name' && f.resource === 'product:' + draft.id,
    ).status,
    'unverified',
  );
  assert.doesNotMatch(
    JSON.stringify(first),
    /private-sku-|inventory|password|quantity|"price"/,
  );
  const chunk = await read(scan + '&limit=1');
  assert(chunk.scan.next);
  const next = await read(scan + '&limit=1&after=' + chunk.scan.next);
  assert.deepEqual(
    new Set([...chunk.scan.roots, ...next.scan.roots]),
    new Set([draft.id, live.id]),
  );
  assert.equal((await read(scan + '&id=' + archived.id)).total, 0);
  await db.product.update({
    where: { id: draft.id },
    data: { description: '修订说明', inventory: { update: { quantity: 55 } } },
  });
  await db.productVariant.update({
    where: { id: variants[0].id },
    data: { sortOrder: 8 },
  });
  const changed = await read(url);
  assert.deepEqual(
    changed.rows
      .filter(
        r =>
          first.rows.find(f => f.key === r.key)?.sourceVersion !==
          r.sourceVersion,
      )
      .map(f => f.field),
    ['description'],
  );
  const stale = changed.rows.find(
    r => r.resource === 'variant:' + variants[0].id,
  );
  for (const invalid of [
    scan + '&limit=101',
    url + '&after=another',
    scan + '&id=%2F',
    endpoint + '&scope=other',
  ])
    assert.equal((await get(invalid)).status(), 400);
  for (const path of [url, url.replace('preparation', 'published')]) {
    assert.equal(
      (
        await page.request.post(path, {
          data: { key: stale.key, revision: stale.revision, action: 'publish' },
        })
      ).status(),
      400,
    );
  }
  await db.productVariant.delete({ where: { id: variants[0].id } });
  const rejected = await page.request.post(url, {
    data: {
      key: stale.key,
      revision: stale.revision,
      action: 'draft',
      text: 'red',
    },
  });
  assert.equal(rejected.status(), 409);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/translations');
  await page.getByLabel(/盘点范围|Inventory scope/).selectOption('product');
  await page
    .getByRole('link', { name: '修订说明', exact: true })
    .press('Enter');
  await page.waitForURL(
    u =>
      u.pathname === '/admin/products' &&
      u.searchParams.get('owner') === 'product:' + draft.id,
  );
  await page.getByLabel(/人工译文|Manual translation/).fill('updated copy');
  await page
    .getByRole('button', { name: /保存候选|Save candidate/ })
    .press('Enter');
  await page.getByText(/已保存候选|Candidate saved/).waitFor();
  assert.equal(
    (await read(url)).rows.find(r => r.field === 'description').candidate,
    'updated copy',
  );
  assert.equal(
    (await read(endpoint + '&scope=published&kind=product')).complete,
    2,
  );
  console.log(
    'B1: saved draft, public 2/4, scoped lookup, cursor, source-only diff, deleted variant 409 and narrow-screen editor OK',
  );
};
