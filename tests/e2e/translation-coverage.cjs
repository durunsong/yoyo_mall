const assert = require('node:assert/strict');
const checkFilters = require('./translation-filters.cjs');
const { createHash } = require('node:crypto');
const hash = s => createHash('sha256').update(JSON.stringify(s)).digest('hex');
module.exports = async function coverage(db, a, visitor) {
  const endpoint = '/api/admin/translations?locale=en-US';
  const api = a.context().request;
  const get = async () => {
    const response = await api.get(endpoint);
    assert.equal(response.status(), 200, 'admin coverage endpoint');
    return response.json();
  };
  const sku = 'coverage-sample';
  const product = await db.product.create({
    data: {
      sku,
      slug: sku,
      name: '春日新品',
      description: '短袖',
      shortDesc: '纯棉',
      metaTitle: '初春',
      price: 18,
      status: 'PUBLISHED',
      category: { create: { name: '衬衫', slug: sku } },
    },
  });
  const resource = 'product:' + product.id;
  const entries = [
    ['name', 'Spring'],
    ['description', 'Short sleeves'],
    ['metaTitle', 'Spring draft'],
  ];
  await db.catalogTranslation.createMany({
    data: entries.map(([field, text]) => ({
      field,
      resource,
      locale: 'en-US',
      text,
      published: field !== 'metaTitle',
      sourceVersion: hash(product[field]),
    })),
  });
  const scan = async () =>
    (await get()).rows.filter(r => r.resource === resource);
  const sample = await scan();
  assert.equal(sample.length, 4);
  assert.equal(sample.filter(r => r.status === 'published').length, 2);
  assert.deepEqual(await scan(), sample);
  for (const method of ['get', 'post'])
    assert(
      [401, 403].includes(
        (await visitor.context().request[method](endpoint)).status(),
      ),
    );
  const open = async () => {
    await a.goto('/admin/translations');
    await a
      .getByText(/筛选结果|Matching fields/)
      .first()
      .waitFor();
    await a
      .getByRole('searchbox', { name: /资源筛选|Filter resources/ })
      .fill(resource);
  };
  await a.setViewportSize({ width: 1280, height: 820 });
  await open();
  await checkFilters(a);
  await a.setViewportSize({ width: 320, height: 820 });
  await checkFilters(a);
  await a.setViewportSize({ width: 1280, height: 820 });
  await a.getByText(/AI disabled|AI 未启用/).waitFor();
  assert.equal(
    (await api.post('/api/admin/translations/tasks', { data: {} })).status(),
    503,
  );
  await a.getByText('2 / 4', { exact: true }).waitFor();
  await db.product.update({
    where: { id: product.id },
    data: { name: '夏日新品' },
  });
  const changed = await scan();
  assert.deepEqual(
    changed.filter(i => i.status === 'stale').map(i => i.field),
    ['name'],
  );
  const edit = (row, text) =>
    api.post(endpoint, {
      data: { key: row.key, revision: row.revision, action: 'draft', text },
    });
  assert.equal(
    (
      await edit(
        sample.find(i => i.field === 'name'),
        'Stale',
      )
    ).status(),
    409,
  );
  await open();
  await a.getByText('1 / 4', { exact: true }).waitFor();
  const link = a.locator('a').filter({ hasText: '夏日新品' });
  await link.focus();
  await a.keyboard.press('Enter');
  await a.waitForURL(/admin\/products\?translate=/);
  const input = a.getByRole('textbox', { name: /人工译文|Manual translation/ });
  await input.fill('Summer arrivals');
  await a.getByRole('button', { name: /保存候选|Save candidate/ }).click();
  await a.getByText(/已保存候选|Candidate saved/).waitFor();
  assert.equal(
    (
      await db.catalogTranslation.findFirstOrThrow({
        where: { resource, field: 'name' },
      })
    ).text,
    'Spring',
  );
  await a
    .getByRole('button', { name: /核对并发布|Review and publish/ })
    .click();
  await a.getByText(/发布成功|Published successfully/).waitFor();
  assert.equal((await scan()).filter(r => r.status === 'published').length, 2);
  await db.catalogTranslation.updateMany({
    where: { resource, field: 'name' },
    data: { sourceVersion: '' },
  });
  assert.equal(
    (await scan()).find(r => r.field === 'name').status,
    'unverified',
  );
  await db.product.update({
    where: { id: product.id },
    data: { status: 'DRAFT' },
  });
  assert.equal((await scan()).length, 0);
  await db.searchPromptConfig.upsert({
    where: { id: 'global' },
    update: {},
    create: {
      id: 'global',
      revision: 1,
      config: {
        zh: '找一找',
        en: '',
        items: [
          {
            kind: 'keyword',
            target: 'spring',
            enabled: true,
            order: 1,
            zh: '春装',
            en: 'Spring wear',
            zhAliases: '',
            enAliases: '',
          },
        ],
      },
    },
  });
  await db.homeConfig.create({
    data: {
      modules: [
        {
          id: 'sample',
          type: 'product-section',
          enabled: true,
          config: { title: '本周新品' },
        },
      ],
    },
  });
  const result = await get();
  assert(
    !/example.invalid|shippingAddress|password|apiKey|contactEmail|imageUrl/.test(
      JSON.stringify(result),
    ),
  );
  const { user } = await (await api.get('/api/auth/session')).json();
  await a
    .context()
    .addCookies(
      ['locale', `locale-${user.id}`].map(name => ({
        name,
        value: 'zh-CN',
        url: new URL(a.url()).origin,
      })),
    );
  await a.setViewportSize({ width: 390, height: 844 });
  for (const [original, path] of [
    ['春装', 'settings'],
    ['本周新品', 'home-config'],
  ]) {
    const row = result.rows.find(r => r.original === original);
    assert(row);
    await a.goto('/admin/translations');
    await a.getByRole('heading', { name: '翻译中心' }).waitFor();
    await a.locator('a').filter({ hasText: original }).first().click();
    await a.waitForURL(new RegExp('admin/' + path + '\\?translate='));
    await input.waitFor();
    assert(
      await a.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  const search = '/api/admin/search-prompts';
  const old = result.rows.find(r => r.original === '春装');
  assert.equal(old.status, 'unverified');
  assert.equal(
    (
      await api.post(endpoint, {
        data: { action: 'verify', key: old.key, revision: old.revision },
      })
    ).status(),
    200,
  );
  const current = async () =>
    (await get()).rows.find(r => r.original === '春装');
  assert.equal((await current()).status, 'published');
  assert.equal((await edit(await current(), 'Spring draft')).status(), 200);
  assert.equal((await current()).status, 'published');
  const { config, revision } = await (await api.get(search)).json();
  config.items[0].order = 3;
  assert.equal(
    (await api.put(search, { data: { config, revision } })).status(),
    200,
  );
  assert.equal(
    (await current()).key,
    old.key,
    'reordering an old prompt preserves its work',
  );
  assert.equal((await current()).candidate, 'Spring draft');
  const next = await (await api.get(search)).json();
  next.config.items[0].zh = '春装新款';
  assert.equal(
    (
      await api.put(search, {
        data: { config: next.config, revision: next.revision },
      })
    ).status(),
    200,
  );
  assert.equal((await get()).rows.find(r => r.key === old.key).status, 'stale');
  console.log(
    'Translation coverage: 2/4 → 1/4 → 2/4, stale rejection, draft isolation, unknown source, disabled, product/search/module links, keyboard, mobile and access OK',
  );
};
