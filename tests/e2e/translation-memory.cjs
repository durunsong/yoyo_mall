const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
module.exports = async ({
  db,
  base,
  a,
  ctx,
  post,
  captured,
  login,
  localOnly,
}) => {
  const global = { id: 'global' };
  const previous = (
    await db.systemSettings.findUniqueOrThrow({ where: global })
  ).languageDirectory;
  const languages = [
    { code: 'zh-CN', state: 'published' },
    { code: 'en-US', state: 'published', source: 'zh-CN' },
    { code: 'ja-JP', state: 'draft', source: 'zh-CN' },
  ];
  await db.systemSettings.update({
    where: global,
    data: { languageDirectory: languages },
  });
  const other = await ctx.browser().newContext({ baseURL: base });
  await other.route('**/*', localOnly);
  const path = '/api/admin/translations',
    terms = path + '/terms?locale=en-US',
    list = path + '?locale=en-US';
  const preview = (p, locale = 'en-US') =>
    path + '/memory?kind=product&id=' + p.id + '&locale=' + locale;
  const product = async name => {
    const sku = randomUUID();
    return db.product.create({
      data: {
        name,
        sku,
        slug: sku,
        status: 'PUBLISHED',
        price: 30,
        description: '<b>Nord XR12 {{count}} 黑色</b>',
        category: { create: { slug: sku, name: '书架' } },
        variants: {
          create: {
            sku: randomUUID(),
            name: '颜色',
            price: 30,
            attributes: {
              create: [
                { name: '颜色', value: '黑色' },
                { name: '系列', value: '黑色' },
              ],
            },
          },
        },
      },
      include: { variants: { include: { attributes: true } } },
    });
  };
  const color = p =>
    'attribute:' + p.variants[0].attributes.find(v => v.name === '颜色').id;
  const current = async (resource, field = 'value') =>
    (await (await ctx.request.get(list)).json()).rows.find(
      r => r.resource === resource && r.field === field,
    );
  const write = async (row, action, text) =>
    ctx.request.post(list, {
      data: { action, text, key: row.key, revision: row.revision },
    });
  const inspect = async (p, locale) =>
    await (await ctx.request.get(preview(p, locale))).json();
  const button = name => a.getByRole('button', { name, exact: true });
  try {
    assert.equal((await other.request.get(terms)).status(), 401);
    const one = await product('黑色'),
      two = await product('黑色新款'),
      three = await product('黑色配件');
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto('/admin/translations');
    await a
      .getByText(/筛选结果/)
      .first()
      .waitFor();
    await a
      .getByRole('main')
      .locator('summary')
      .filter({ hasText: /术语与记忆.*en-US/ })
      .press('Enter');
    async function save(term, target) {
      await a.getByLabel('原词', { exact: true }).fill(term);
      await a.getByLabel('指定译法', { exact: true }).fill(target);
      const saved = a.waitForResponse(
        r => r.url() === base + terms && r.request().method() === 'POST',
      );
      await button('保存术语').press('Enter');
      const response = await saved;
      assert.equal(response.status(), 200);
      return (await response.json()).rules.find(r => r.term === term);
    }
    await save('Nord', '');
    const term = await save('黑色', 'Black');
    assert(
      await a.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const source = await current(color(one));
    assert.equal((await write(source, 'draft', 'Black')).status(), 200);
    assert.equal(
      (await write(await current(color(one)), 'publish')).status(),
      200,
    );
    const fixed = await current(color(one));
    assert(fixed.locked);
    assert.equal(fixed.text, 'Black');
    const desc = await current('product:' + one.id, 'description');
    for (const bad of [
      '<b>Nord XR12 Black</b>',
      '<b>Nord XR13 {{count}} Black</b>',
      'Nord XR12 {{count}} Black',
    ])
      assert.equal((await write(desc, 'draft', bad)).status(), 400);
    assert.equal(
      (await current('product:' + one.id, 'description')).candidate,
      '',
    );
    const calls = captured.length;
    await a.setViewportSize({ width: 1280, height: 850 });
    await a.goto('/admin/products?id=' + two.id);
    await button('编辑商品 ' + two.name).press('Enter');
    await button('编辑译文').press('Enter');
    await button('预检术语与记忆').press('Enter');
    await a.getByText(/name · 黑色新款 · 未命中/).waitFor();
    await button(/复用 #\d+ · Black/).press('Enter');
    await a.getByText(/value · 黑色 · 已生成待审候选/).waitFor();
    const pending = await current(color(two));
    assert.equal(pending.origin, 'memory');
    assert.equal(pending.review, 'pending');
    assert(!pending.published);
    const results = await inspect(three),
      hit = results.find(r => r.token);
    assert.equal(hit.resource, color(three));
    assert.equal(results.filter(r => r.token).length, 1);
    assert(!(await inspect(three, 'ja-JP')).some(r => r.token));
    assert(!(await inspect(one)).some(r => r.token));
    const item = await current(color(three));
    const batch = randomUUID();
    await post({
      action: 'start',
      batch,
      locale: 'en-US',
      fields: [{ key: item.key, revision: item.revision }],
    });
    await post({ action: 'run', batch, key: item.key, attempts: 0 });
    const task = await db.translationTask.findFirstOrThrow({
      where: { batch },
    });
    assert.equal(task.decisionId, hit.decision);
    assert.equal(task.matchReason, 'REVIEWED');
    assert.equal(captured.length, calls);
    await post(
      {
        action: 'start',
        batch: randomUUID(),
        locale: 'en-US',
        fields: [{ key: fixed.key, revision: fixed.revision }],
      },
      409,
    );
    const fresh = await product('黑色四号');
    const old = (await inspect(fresh)).find(r => r.token);
    await a.goto('/admin/translations');
    await a
      .getByText(/筛选结果/)
      .first()
      .waitFor();
    await a
      .getByRole('main')
      .locator('summary')
      .filter({ hasText: /术语与记忆.*en-US/ })
      .press('Enter');
    const label = a.getByText(/黑色 → Black/).locator('..');
    await label.getByRole('button', { name: '修改术语' }).press('Enter');
    const updated = await save('黑色', 'Charcoal');
    assert.equal(updated.revision, 2);
    assert.equal(
      (
        await ctx.request.post(preview(fresh), { data: { token: old.token } })
      ).status(),
      409,
    );
    assert(!(await inspect(fresh)).some(r => r.token));
    const bad = await save('黑', 'Dark');
    const collision = (await inspect(fresh)).find(
      r => r.resource === color(fresh) && r.field === 'value',
    );
    assert.equal(collision.reason, `CONFLICT:${term.id},${bad.id}`);
    const disabled = a.waitForResponse(
      r => r.url() === base + terms && r.request().method() === 'POST',
    );
    await a
      .getByText(/黑 → Dark/)
      .locator('..')
      .getByRole('button', { name: '停用术语' })
      .press('Enter');
    assert.equal((await disabled).status(), 200);
    assert.equal(
      await db.adminAudit.count({
        where: { action: 'translation.term.disable', objectId: String(bad.id) },
      }),
      1,
    );
    const b = await other.newPage();
    await login(b, other, true);
    const stored = (await (await other.request.get(list)).json()).rows.find(
      f => f.resource === color(one) && f.field === 'value',
    );
    assert.deepEqual(stored, fixed);
    assert.equal(captured.length, calls);
    const review = await other.request.post(path + '/review', {
      data: {
        action: 'approve',
        locale: 'en-US',
        fields: [{ key: pending.key, revision: pending.revision }],
      },
    });
    assert(
      ['STALE', 'FORMAT'].includes((await review.json()).results[0].error),
    );
    console.log(
      'B3: terms, reviewed color reuse via editor and tasks, zero calls, different context and language, tamper, audit, stale token, lock and live isolation OK',
    );
  } finally {
    await other.close();
    await db.systemSettings.update({
      where: global,
      data: {
        languageDirectory: previous ?? require('@prisma/client').Prisma.DbNull,
      },
    });
  }
};
