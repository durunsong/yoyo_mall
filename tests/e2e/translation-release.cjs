const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const adminSession = require('./admin-session.cjs');
const { run } = require('./translation-worker.cjs');
module.exports = async (db, base) => {
  const en = 'en-US',
    ja = 'ja-JP';
  await db.systemSettings.update({
    where: { id: 'global' },
    data: {
      languageDirectory: [
        { code: 'zh-CN', state: 'published' },
        ...[en, ja].map(code => ({
          code,
          state: 'published',
          source: 'zh-CN',
        })),
      ],
    },
  });
  await db.translationBudget.upsert({
    where: { id: 'global' },
    create: { id: 'global', daily: 100000, monthly: 100000, concurrency: 4 },
    update: { daily: 100000, monthly: 100000 },
  });
  await db.translationService.upsert({
    where: { locale_scope: { locale: en, scope: 'catalog' } },
    create: { locale: en, scope: 'catalog', mode: 'economy' },
    update: { mode: 'economy' },
  });
  await adminSession(db, base, async ({ a, ctx, id, login, localOnly }) => {
    const root = '/api/admin/translations',
      review = root + '/review',
      resource = 'product:' + id;
    const direct =
      '/api/admin/catalog-translations?kind=product&id=' + id + '&locale=' + en;
    const images = [
      await db.productImage.create({
        data: {
          productId: id,
          url: 'https://example.invalid/one',
          alt: '杯底',
        },
      }),
      await db.productImage.create({
        data: {
          productId: id,
          url: 'https://example.invalid/two',
          alt: '杯盖',
        },
      }),
    ];
    await db.product.update({
      where: { id },
      data: { name: '茶杯', description: '瓷器', shortDesc: '夏天' },
    });
    const api = ctx.request;
    const fresh = await ctx.browser().newContext({ baseURL: base });
    await fresh.route('**/*', localOnly);
    const second = await fresh.newPage();
    await login(second, fresh, true);
    const inventory = async (locale, client = api) =>
      (await (await client.get(root + '?locale=' + locale)).json()).rows;
    const get = async (locale, field, client = api) =>
      (await inventory(locale, client)).find(
        r => r.resource === resource && r.field === field,
      );
    const field = ({ locale, key, revision }) => ({ locale, key, revision });
    async function draft(locale, name, text) {
      const { key, revision } = await get(locale, name);
      const res = await api.post(root + '?locale=' + locale, {
        data: { action: 'draft', key, revision, text },
      });
      assert.equal(res.status(), 200, await res.text());
      return field(await get(locale, name));
    }
    async function act(action, fields) {
      const res = await api.post(review, {
        data: { action, locale: en, fields },
      });
      assert.equal(res.status(), 200, await res.text());
      return res.json();
    }
    const jp = await draft(ja, 'name', '湯のみ'),
      desc = await draft(en, 'description', 'Porcelain'),
      short = await draft(en, 'shortDesc', 'Summer');
    assert(
      (await act('approve', [jp, desc, short])).results.every(r => !r.error),
    );
    const group = [
      field(await get(en, 'description')),
      field(await get(ja, 'name')),
      field(await get(en, 'shortDesc')),
    ];
    await db.$executeRawUnsafe(
      'ALTER TABLE translation_refreshes ADD CONSTRAINT injected_refresh_failure CHECK ("flushedAt" IS NULL) NOT VALID',
    );
    try {
      for (let i = 0; i < 2; i++) {
        const receipt = await act('publish', group);
        assert.deepEqual(
          receipt.results.map(r => r.error),
          ['REQUIRED', undefined, 'REQUIRED'],
        );
        assert.equal(receipt.pending, 1);
      }
    } finally {
      await db.$executeRawUnsafe(
        'ALTER TABLE translation_refreshes DROP CONSTRAINT injected_refresh_failure',
      );
    }
    assert.equal(
      await db.translationDecision.count({
        where: { key: jp.key, action: 'publish' },
      }),
      1,
    );
    assert.equal(
      await db.catalogTranslation.count({ where: { resource, locale: en } }),
      0,
    );
    assert.equal((await get(ja, 'name', fresh.request)).text, '湯のみ');
    assert.equal((await get(ja, 'name', fresh.request)).status, 'published');
    await a.setViewportSize({ width: 390, height: 840 });
    await a.goto('/admin/translations');
    await a
      .getByText(/筛选结果|Matching fields/)
      .first()
      .waitFor();
    const language = a.getByRole('combobox', {
      name: /目标语言|Target language/,
    });
    await language.selectOption(ja);
    const open = async () => {
      await a
        .getByText(/筛选结果|Matching fields/)
        .first()
        .waitFor();
      const summary = a
        .locator('summary:visible')
        .filter({ hasText: /预览与审核|Preview and review/ });
      await summary
        .filter({ hasText: await language.inputValue() })
        .press('Enter');
    };
    await open();
    const click = async name => {
      const [res] = await Promise.all([
        a.waitForResponse(
          r => r.url() === base + review && r.request().method() === 'POST',
        ),
        a.getByRole('button', { name }).press('Enter'),
      ]);
      assert.equal(res.status(), 200);
      return res.json();
    };
    assert.equal((await click(/补偿缓存刷新|Retry cache refresh/)).pending, 0);
    async function publicName(expected) {
      const guest = await ctx.browser().newContext({ baseURL: base });
      try {
        await guest.addCookies([{ url: base, name: 'locale', value: ja }]);
        const response = await guest.request.get('/api/products/' + id);
        assert.equal(response.status(), 200);
        assert.equal((await response.json()).data.name, expected);
      } finally {
        await guest.close();
      }
    }
    await publicName('湯のみ');
    const prior = await db.translationDecision.findFirstOrThrow({
      where: { key: jp.key, action: 'publish' },
    });
    const revised = await draft(ja, 'name', '茶わん');
    await act('approve', [revised]);
    await act('publish', [field(await get(ja, 'name'))]);
    assert.equal((await get(ja, 'name', fresh.request)).text, '茶わん');
    await publicName('茶わん');
    await a.reload();
    await a
      .getByText(/筛选结果|Matching fields/)
      .first()
      .waitFor();
    await language.selectOption(ja);
    await open();
    const section = key => a.locator(`[data-review="${key}"]`);
    await section(jp.key)
      .getByRole('button', { name: /版本记录|Version history/ })
      .press('Enter');
    assert(!(await click(new RegExp('#' + prior.id + '$'))).results[0].error);
    const restored = await db.translationDecision.findFirstOrThrow({
      where: { key: jp.key, action: 'restore' },
    });
    assert(
      restored.id > prior.id &&
        restored.restoredFrom === prior.id &&
        restored.operator === prior.operator,
    );
    assert.equal((await get(ja, 'name', fresh.request)).text, '湯のみ');
    await publicName('湯のみ');
    const name = await draft(en, 'name', 'Denied cup');
    await language.selectOption(en);
    await open();
    await section(name.key).getByRole('checkbox').press('Space');
    assert(!(await click(/驳回所选|Reject selected/)).results[0].error);
    const snapshot = async () => (await api.get(direct)).json();
    async function legacy(revision, field, text) {
      return api.put(direct, {
        data: {
          revision,
          published: true,
          changes: [{ resource, field, text }],
        },
      });
    }
    const before = await snapshot();
    assert.equal(
      (
        await api.put(direct, {
          data: {
            revision: before.revision,
            published: false,
            changes: [{ resource, field: 'name', text: 'Denied cup' }],
          },
        })
      ).status(),
      409,
    );
    assert.equal(
      (await legacy(before.revision, 'name', 'Denied cup')).status(),
      409,
    );
    assert.equal(
      (await legacy(before.revision, 'description', 'Porcelain')).status(),
      409,
    );
    const change = await fresh.request.patch('/api/products/' + id, {
      data: { shortDesc: '冬季', autoTranslate: false },
    });
    assert.equal(change.status(), 409, await change.text());
    assert.equal((await change.json()).error, 'REVIEW_COPY');
    const copyUrl = root + '/product-copy?id=' + id;
    const releaseUrl = root + '/product-release?id=' + id;
    const copy = await (await fresh.request.get(copyUrl)).json();
    const saved = await fresh.request.post(copyUrl, {
      data: { ...copy, shortDesc: '冬季' },
    });
    assert.equal(saved.status(), 200, await saved.text());
    const preview = await (await fresh.request.get(releaseUrl)).json();
    const published = await fresh.request.post(releaseUrl, {
      data: { revision: preview.revision, groups: [] },
    });
    assert.equal(published.status(), 200, await published.text());
    assert.equal(
      (await db.product.findUniqueOrThrow({ where: { id } })).shortDesc,
      '冬季',
    );
    assert.equal(
      (await legacy(before.revision, 'shortDesc', 'Summer')).status(),
      409,
    );
    assert.deepEqual(
      (await act('publish', [group[0], group[2]])).results.map(r => r.error),
      ['STALE', 'STALE'],
    );
    assert.equal(
      await db.catalogTranslation.count({ where: { resource, locale: en } }),
      0,
    );
    const server = require('node:http').createServer(async (req, res) => {
      let body = '';
      for await (const c of req) body += c;
      const {
        target,
        rows: [{ id }],
      } = JSON.parse(body);
      res.end(
        JSON.stringify({ target, rows: [{ id, text: 'Cup image' }], units: 1 }),
      );
    });
    await new Promise((resolve, reject) =>
      server.on('error', reject).listen(35084, '127.0.0.1', resolve),
    );
    try {
      for (const [i, image] of images.entries()) {
        const row = (await inventory(en)).find(
          r => r.resource === 'image:' + image.id,
        );
        const batch = randomUUID();
        const response = await api.post(root + '/tasks', {
          data: {
            action: 'start',
            locale: en,
            batch,
            fields: [{ key: row.key, revision: row.revision }],
          },
        });
        assert.equal(response.status(), 200, await response.text());
        await run(batch, i ? 'release-alt' : undefined);
        const after = (await inventory(en)).find(r => r.key === row.key);
        assert.equal(after.published, !!i, JSON.stringify(after));
        assert.equal(after.candidate, i ? '' : 'Cup image');
        if (i)
          assert.equal(
            await db.adminAudit.count({
              where: {
                action: 'translation.auto.image-alt',
                objectId: row.key,
              },
            }),
            1,
          );
      }
    } finally {
      await new Promise(r => server.close(r));
    }
    await fresh.close();
    console.log(
      'D2: atomic multilingual selection, replay, cache compensation, new restore, denied legacy, stale second editor and opt-in alt OK',
    );
  });
};
