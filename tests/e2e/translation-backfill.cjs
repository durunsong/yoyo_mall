const assert = require('node:assert/strict');
const fs = require('node:fs');
const adminSession = require('./admin-session.cjs');
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/yoyo_backfill_test');
assert.equal(process.env.YOYO_BACKFILL_TEST, '1');
const { prisma: db } = require('../../src/lib/prisma');
const { drain } = require('../../src/lib/server/translation-jobs');
const { sourceRevision } = require('../../src/lib/server/catalog-content');
const base = 'http://127.0.0.1:35057',
  locale = 'ja-JP',
  endpoint = '/api/admin/translations/backfill?locale=ja-JP&kind=product';
(async () => {
  await db.systemSettings.create({
    data: { id: 'global', defaultLanguage: 'zh-CN' },
  });
  const category = await db.category.create({
    data: { name: '家具', slug: 'chairs' },
  });
  for (let i = 0; i < 10; i++) {
    const id = '000chair' + i;
    await db.product.create({
      data: {
        id,
        categoryId: category.id,
        sku: id,
        slug: id,
        name: '木椅',
        price: 20,
        weight: 0.5,
        status: i === 9 ? 'ARCHIVED' : 'PUBLISHED',
        inventory: { create: { quantity: 3 } },
      },
    });
  }
  const copy = {
    resource: 'product:000chair0',
    field: 'name',
    sourceVersion: sourceRevision('木椅', 'zh-CN'),
    published: true,
  };
  await db.catalogTranslation.createMany({
    data: [
      { ...copy, locale: 'en-US', text: 'Chair' },
      { ...copy, locale, text: '椅子' },
      {
        ...copy,
        locale,
        resource: 'product:000chair1',
        text: '旧版',
        sourceVersion: 'legacy',
      },
    ],
  });
  await db.translationService.create({
    data: { locale, scope: 'catalog', mode: 'manual' },
  });
  await adminSession(db, base, async ({ a, ctx, localOnly }) => {
    const press = name =>
      a.getByRole('button', { name, exact: true }).press('Enter');
    await a.goto('/admin/settings');
    await a.getByLabel('新语言代码').fill(locale);
    await press('添加草稿');
    await a.getByLabel('ja-JP 显示名称').fill('日本語');
    await a.getByLabel('ja-JP 来源语').selectOption('zh-CN');
    const [save] = await Promise.all([
      a.waitForResponse(
        r =>
          r.url() === base + '/api/admin/settings' &&
          r.request().method() === 'PUT',
      ),
      press('保存设置'),
    ]);
    assert.equal(save.status(), 200, await save.text());
    await a.reload();
    const guest = await ctx.browser().newContext({ baseURL: base });
    await guest.route('**/*', localOnly);
    assert.equal((await guest.request.get(endpoint)).status(), 401);
    const lock =
      '/api/admin/translations?scope=preparation&kind=product&id=000chair2&locale=' +
      locale;
    const {
      rows: [{ key, revision }],
    } = await (await ctx.request.get(lock)).json();
    assert.equal(
      (
        await ctx.request.post(lock, {
          data: { action: 'draft', key, revision, text: '手動' },
        })
      ).status(),
      200,
    );
    const open = action =>
      Promise.all([
        a.waitForResponse(
          r => r.url() === base + '/api/auth/session' && r.ok(),
        ),
        action(),
      ]);
    await open(() =>
      a.getByRole('link', { name: 'ja-JP 历史补译 · 在售商品' }).press('Enter'),
    );
    const progress = async name => {
      const [res] = await Promise.all([
        a.waitForResponse(r => r.url() === base + endpoint),
        press(name),
      ]);
      assert.equal(res.status(), 200, await res.text());
      const value = await res.json();
      if (value)
        await a.getByText(new RegExp(' · ' + value.revision + '$')).waitFor();
      return value;
    };
    await progress('刷新进度');
    await progress('重新预估');
    const partial = await progress('处理下一批');
    assert(partial.after);
    assert.equal(partial.totals.total, 5);
    const paused = await progress('暂停扫描');
    await a.goto('about:blank');
    await drain(0);
    assert.equal(
      (await db.translationBackfill.findFirst()).revision,
      paused.revision,
    );
    await open(() => a.goto('/admin/translations?backfill=ja-JP&kind=product'));
    assert.equal((await progress('刷新进度')).after, partial.after);
    await progress('继续扫描');
    await a.goto('about:blank');
    await drain(0);
    await open(() => a.goto('/admin/translations?backfill=ja-JP&kind=product'));
    const estimate = await progress('刷新进度');
    assert.equal(estimate.phase, 'done');
    assert.deepEqual(estimate.totals, {
      total: 10,
      published: 1,
      unknown: 1,
      candidate: 1,
      missing: 7,
      fallback: 8,
    });
    assert.equal(await db.translationTask.count(), 0);
    await progress('启动补译');
    await progress('处理下一批');
    await db.product.update({
      where: { id: '000chair3' },
      data: { name: '长木椅' },
    });
    await drain(10);
    const tasks = await db.translationTask.findMany();
    assert.equal(tasks.length, 7);
    assert(
      tasks.every(
        t =>
          t.locale === locale &&
          t.triggerMode === 'backfill' &&
          t.state === 'failed',
      ),
    );
    assert.equal(tasks.find(t => t.productId === '000chair3').error, 'STALE');
    assert.equal(
      tasks.find(t => t.productId === '000chair4').error,
      'DISABLED',
    );
    await progress('刷新进度');
    await progress('重新预估');
    await drain(0);
    await drain(0);
    const repeat = await progress('刷新进度');
    assert.equal(repeat.totals.failed, 6);
    assert.equal(repeat.totals.missing, 1);
    await progress('启动补译');
    await drain(0);
    await drain(0);
    assert.equal(await db.translationTask.count(), 8);
    await drain(10);
    for (const width of [320, 1024, 1920]) {
      await a.setViewportSize({ width, height: 844 });
      assert(
        await a.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    const [file] = await Promise.all([
      a.waitForEvent('download'),
      press('导出缺项译稿'),
    ]);
    const [old, current] = JSON.parse(
      fs.readFileSync(await file.path(), 'utf8'),
    );
    assert.equal(old.id, '000chair3');
    assert.equal(current.id, '000chair4');
    await db.product.update({
      where: { id: old.id },
      data: { name: '新木椅' },
    });
    const valid = { ...current, text: '木の椅子' };
    await a.getByLabel(/导入人工译稿/).setInputFiles({
      name: 'ja.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify([
          { ...old, text: '古い' },
          valid,
          { ...valid, price: 1 },
        ]),
      ),
    });
    await a.getByText('第 1 行：STALE；第 2 行：OK；第 3 行：FORMAT').waitFor();
    const work = await db.translationWork.findMany({
      orderBy: { resource: 'asc' },
    });
    assert.deepEqual(
      work.map(w => [w.draft, w.locked]),
      [
        ['手動', true],
        ['木の椅子', true],
      ],
    );
    assert.equal(await db.catalogTranslation.count(), 3);
    assert.equal(
      (await guest.request.get('/locales/ja-JP/cart')).status(),
      404,
    );
    await a.goto('/admin/settings');
    await press('管理语言包 ja-JP');
    await press('生成待补键集 ja-JP');
    const input = a.getByLabel('候选语言包 ja-JP');
    await input.waitFor();
    assert.equal(JSON.parse(await input.inputValue()).cart.empty, '');
    const reference = await (
      await ctx.request.get(
        '/api/admin/settings/language-packs?locale=ja-JP&template=1',
      )
    ).json();
    reference.navigation.language = '言語';
    reference.cart.empty = '空のカート';
    const bad = structuredClone(reference);
    delete bad.checkout.result.login;
    bad.navigation.unread = '{{wrong}}';
    await input.fill(JSON.stringify(bad));
    await press('校验并预览候选');
    await a.getByText(/待修正 2 · 空のカート/).waitFor();
    assert(await a.getByRole('button', { name: '保存候选版本' }).isDisabled());
    await input.fill(JSON.stringify(reference));
    await press('校验并预览候选');
    await press('保存候选版本');
    await a.getByText('空のカート', { exact: true }).waitFor();
    await press('发布所选版本 ja-JP');
    await a.getByText(/当前版本：c/).waitFor();
    assert.equal(
      (await guest.request.get('/locales/ja-JP/cart')).status(),
      404,
    );
    await guest.close();
    console.log(
      'D4: 10 public fields, 7 queued, 1 changed, paused cursor, protected edits, scoped import, pack draft and approval OK',
    );
  });
})()
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
