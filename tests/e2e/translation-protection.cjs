const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const hash = s => createHash('sha256').update(JSON.stringify(s)).digest('hex');
module.exports = async ({
  db,
  base,
  a,
  ctx,
  id,
  login,
  localOnly,
  post,
  interrupt,
}) => {
  const resource = 'product:' + id,
    locale = 'ja-JP',
    field = 'name';
  const endpoint = '/api/admin/translations?locale=' + locale;
  const direct =
    '/api/admin/catalog-translations?kind=product&id=' +
    id +
    '&locale=' +
    locale;
  const review = '/api/admin/translations/review';
  const saved = (
    await db.systemSettings.findUniqueOrThrow({ where: { id: 'global' } })
  ).languageDirectory;
  const languages = [
    { code: 'en-US', state: 'published' },
    { code: 'zh-CN', state: 'published' },
    { code: locale, state: 'draft' },
  ];
  await db.systemSettings.update({
    where: { id: 'global' },
    data: { languageDirectory: languages },
  });
  const other = await ctx.browser().newContext({ baseURL: base });
  await other.route('**/*', localOnly);
  const read = async () =>
    (await (await ctx.request.get(endpoint)).json()).rows.find(
      f => f.resource === resource && f.field === field,
    );
  const history = async key =>
    (await ctx.request.get(review + '?key=' + key)).json();
  const cmd = (row, action, version) => ({
    locale,
    action,
    fields: [{ key: row.key, revision: row.revision, version }],
  });
  const ref = { resource, field, locale };
  await db.catalogTranslation.create({
    data: {
      ...ref,
      sourceVersion: hash('旧标题'),
      published: true,
      text: '旧版',
    },
  });
  const originalEnglish = await db.catalogTranslation.findFirstOrThrow({
    where: { resource, field, locale: 'en-US' },
  });
  try {
    const initial = await read();
    assert.equal(initial.locked, true);
    for (const action of ['unlock', 'publish'])
      assert.equal(
        (
          await other.request.post(review, { data: cmd(initial, action) })
        ).status(),
        401,
      );
    const b = await other.newPage();
    await login(b, other, true);
    await post(
      {
        action: 'start',
        batch: randomUUID(),
        locale,
        fields: [{ key: initial.key, revision: initial.revision }],
      },
      409,
    );
    assert.deepEqual(
      (
        await (
          await ctx.request.post(review, { data: cmd(initial, 'unlock') })
        ).json()
      ).results,
      [{ key: initial.key }],
    );
    const before = await read();
    const previous = await (await other.request.get(direct)).json();
    const edit = (revision, text) =>
      other.request.put(direct, {
        data: {
          revision,
          changes: [{ resource, field, text }],
          published: true,
        },
      });
    await a.setViewportSize({ width: 1280, height: 860 });
    await a.goto('/admin/products?id=' + id);
    const button = name => a.getByRole('button', { name, exact: true });
    await button('编辑商品 IKEA BILLY 书架').press('Enter');
    await button('编辑译文').press('Enter');
    await a.getByLabel('译文语言', { exact: true }).selectOption(locale);
    await a
      .getByLabel('商品名称 · ja-JP', { exact: true })
      .fill('IKEA BILLY 手動の本棚');
    const batch = randomUUID(),
      key = before.key;
    const start = {
      action: 'start',
      batch,
      locale,
      fields: [{ key, revision: before.revision }],
    };
    await post(start);
    const run = { action: 'run', batch, key, attempts: 0 };
    {
      interrupt(async () => {
        const saved = a.waitForResponse(
          r => r.url() === base + direct && r.request().method() === 'PUT',
        );
        await button('发布译文').press('Enter');
        assert.equal((await saved).status(), 200);
      });
      await post(run);
    }
    await post(run);
    assert.equal(
      (await db.translationTask.findFirstOrThrow({ where: { batch } })).error,
      'STALE',
    );
    assert.equal((await edit(previous.revision, '他の担当')).status(), 409);
    await post({ ...start, batch: randomUUID() }, 409);
    const fresh = await read();
    assert.equal(fresh.locked, true);
    assert.equal(fresh.origin, 'manual');
    assert.equal(fresh.text, 'IKEA BILLY 手動の本棚');
    assert(!fresh.candidate);
    assert.deepEqual(
      await db.catalogTranslation.findFirst({
        where: { resource, field, locale: 'en-US' },
      }),
      originalEnglish,
    );
    await db.product.update({
      where: { id },
      data: { name: 'IKEA BILLY 新版书架' },
    });
    const changed = await read();
    assert.equal(changed.status, 'stale');
    assert(changed.stale);
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto('/admin/translations');
    await a
      .getByRole('combobox', { name: /目标语言|Target language/ })
      .selectOption(locale);
    await a
      .locator('summary')
      .filter({ hasText: /(预览与审核|Preview and review).*ja-JP/ })
      .press('Enter');
    const panel = a.locator(`[data-review="${key}"]`);
    const un = a.waitForResponse(
      r => r.url() === base + review && r.request().method() === 'POST',
    );
    await panel
      .getByRole('button', { name: /解除保护|Unlock translation/ })
      .press('Enter');
    assert.deepEqual((await (await un).json()).results, [{ key }]);
    assert.equal((await read()).locked, false);
    assert.equal((await read()).text, 'IKEA BILLY 手動の本棚');
    await a
      .locator('a')
      .filter({ hasText: 'IKEA BILLY 新版书架' })
      .first()
      .press('Enter');
    await button(/确认当前译文来源|Verify live translation/).press('Enter');
    await a.getByText(/已确认来源|Source verified/).waitFor();
    const verified = await read();
    assert(verified.locked);
    assert.equal(verified.status, 'published');
    assert.equal(verified.sourceVersion, hash('IKEA BILLY 新版书架'));
    const old = (await history(key)).find(h => h.action === 'verify');
    assert(old.operator && old.createdAt);
    const revision = async () =>
      (await (await other.request.get(direct)).json()).revision;
    assert.equal(
      (await edit(await revision(), 'IKEA BILLY 新版の本棚')).status(),
      200,
    );
    const newer = await read();
    const restore = () =>
      ctx.request.post(review, { data: cmd(newer, 'restore', old.id) });
    await db.$executeRawUnsafe(
      `ALTER TABLE translation_decisions ADD CONSTRAINT injected_failure CHECK (action <> 'restore') NOT VALID`,
    );
    const count = (await history(key)).length;
    try {
      assert.equal(
        (await (await restore()).json()).results[0].error,
        'UNAVAILABLE',
      );
      assert.deepEqual(await read(), newer);
      assert.equal((await history(key)).length, count);
    } finally {
      await db.$executeRawUnsafe(
        'ALTER TABLE translation_decisions DROP CONSTRAINT injected_failure',
      );
    }
    assert.deepEqual((await (await restore()).json()).results, [{ key }]);
    const latest = (await history(key))[0];
    assert.equal(latest.restoredFrom, old.id);
    assert(latest.id > old.id);
    assert.equal(latest.origin, 'restore');
    assert.equal((await read()).text, 'IKEA BILLY 手動の本棚');
    const legacy = (await history(key)).find(
      h => h.action === 'prior' && h.text === '旧版',
    );
    const recovered = await read();
    assert.equal(
      (
        await (
          await ctx.request.post(review, {
            data: cmd(recovered, 'restore', legacy.id),
          })
        ).json()
      ).results[0].error,
      'STALE',
    );
    assert.deepEqual(
      (
        await (
          await ctx.request.post(review, {
            data: cmd(recovered, 'recover', legacy.id),
          })
        ).json()
      ).results,
      [{ key }],
    );
    assert.equal((await read()).candidate, '旧版');
    assert.equal((await read()).text, 'IKEA BILLY 手動の本棚');
    assert.equal((await history(key))[0].restoredFrom, legacy.id);
    console.log(
      'B2: two admins, late AI, stale replay, other language, locked, unlock, verify, unauthorized, atomic fault and new restore OK',
    );
  } finally {
    await other.close();
    await db.systemSettings.update({
      where: { id: 'global' },
      data: {
        languageDirectory: saved ?? require('@prisma/client').Prisma.DbNull,
      },
    });
  }
};
