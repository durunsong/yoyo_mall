const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { run } = require('./translation-worker.cjs');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base) => {
  const languages = ['en-US', 'ja-JP', 'fr-FR'];
  await db.systemSettings.update({
    where: { id: 'global' },
    data: {
      languageDirectory: [
        { code: 'zh-CN', state: 'published' },
        ...languages.map(code => ({
          code,
          source: 'zh-CN',
          autoTranslate: true,
          state: code === 'en-US' ? 'published' : 'draft',
        })),
      ],
    },
  });
  await db.translationBudget.upsert({
    where: { id: 'global' },
    create: { id: 'global', daily: 100000, monthly: 100000, concurrency: 4 },
    update: { daily: 100000, monthly: 100000, concurrency: 4 },
  });
  for (const locale of languages) {
    const mode = locale === 'fr-FR' ? 'manual' : 'economy';
    await db.translationService.upsert({
      where: { locale_scope: { locale, scope: 'catalog' } },
      create: { locale, scope: 'catalog', mode },
      update: { mode },
    });
  }
  await db.category.create({ data: { name: '改稿专用', slug: randomUUID() } });
  await adminSession(db, base, async ({ a, ctx, localOnly }) => {
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto('/admin/products');
    const form = a.getByRole('dialog');
    const press = (root, name) =>
      root.getByRole('button', { name, exact: true }).press('Enter');
    const sku = randomUUID();
    const setup = async (name, code) => {
      await press(a, '添加商品');
      await form.locator('#add-name').fill(name);
      await form.locator('#add-sku').fill(code);
      await form.locator('#add-price').fill('18');
      await form.locator('#add-inventoryQuantity').fill('16');
      await form.locator('#add-category').click();
      await a.getByRole('option', { name: '改稿专用' }).click();
      assert.match(await form.locator('#add-status').innerText(), /草稿/);
    };
    await setup('陶瓷杯组', sku);
    await press(form, '添加规格');
    const variant = form.getByRole('group', { name: '规格 1', exact: true });
    await variant.getByLabel('规格名称').fill('红色大号');
    await variant.getByLabel('规格 SKU').fill(sku + '-1');
    await variant.getByLabel('规格价格').fill('20');
    await variant.getByLabel('库存总量').fill('7');
    for (const [i, [key, value]] of [
      ['颜色', '红色'],
      ['尺码', '大号'],
    ].entries()) {
      await press(variant, '添加属性');
      await variant.getByLabel('属性名').nth(i).fill(key);
      await variant.getByLabel('属性值').nth(i).fill(value);
    }
    const save = async name => {
      const [reply] = await Promise.all([
        a.waitForResponse(
          r =>
            r.url() === base + '/api/products' &&
            r.request().method() === 'POST',
        ),
        press(form, name),
      ]);
      assert.equal(reply.status(), 201, await reply.text());
      assert.equal(reply.request().postDataJSON().status, 'DRAFT');
      const { data } = await reply.json();
      assert.equal(data.status, 'DRAFT');
      await form.locator('#edit-name').waitFor();
      return data.id;
    };
    const id = await save('保存草稿并一键翻译');
    const guest = await ctx.browser().newContext({ baseURL: base });
    assert.equal(
      (await guest.request.get('/api/products/' + id)).status(),
      404,
    );
    assert.equal(
      (await (await guest.request.get('/api/products?search=' + sku)).json())
        .data.length,
      0,
    );
    await guest.close();
    const intents = await db.translationIntent.findMany({
      where: { productId: id },
    });
    assert.equal(intents.length, 3);
    await press(form, '编辑译文');
    await form.getByText(/ja-JP · waiting/).waitFor();
    const lang = form.getByLabel('译文语言');
    const input = locale =>
      form.getByLabel(`候选 · ${locale} · 商品名称`, { exact: true });
    await form.locator('#edit-price').fill('25');
    await form.locator('#edit-inventoryQuantity').fill('23');
    for (
      let i = 0;
      i < 10 &&
      (await db.translationIntent.count({
        where: { productId: id, completedAt: null },
      }));
      i++
    )
      await run(undefined, 'expand');
    const batch = locale => intents.find(t => t.locale === locale).id;
    const server = require('node:http').createServer(async (req, res) => {
      let body = '';
      for await (const c of req) body += c;
      const {
        target,
        rows: [{ id, text }],
      } = JSON.parse(body);
      setTimeout(
        () =>
          res.end(
            JSON.stringify({
              target,
              rows: [{ id, text: 'Machine ' + text }],
              units: 5,
            }),
          ),
        140,
      );
    });
    await new Promise((resolve, reject) =>
      server.on('error', reject).listen(35084, '127.0.0.1', resolve),
    );
    try {
      await lang.selectOption('ja-JP');
      await input('ja-JP').fill('手描きカップ');
      assert(await lang.isDisabled());
      const persist = async () => {
        await press(form, '保存并锁定 · 商品名称');
        await form.getByText(/候选已保存并保护/).waitFor();
      };
      const slow = run(batch('ja-JP'), 'loop');
      await persist();
      await slow;
      const failed = await db.translationTask.findFirstOrThrow({
        where: {
          batch: batch('en-US'),
          field: 'name',
          resource: 'product:' + id,
        },
      });
      const fieldKey = { batch_key: { batch: failed.batch, key: failed.key } };
      await db.translationTask.update({
        where: fieldKey,
        data: {
          state: 'failed',
          error: 'RATE_LIMIT',
          receipt: 'rejected',
          attempts: 1,
        },
      });
      await run(batch('en-US'), 'loop');
      await run(batch('fr-FR'), 'loop');
      await lang.selectOption('fr-FR');
      await form
        .getByText(/DISABLED/)
        .first()
        .waitFor();
      await input('fr-FR').fill('Tasse');
      await persist();
      await lang.selectOption('en-US');
      await input('en-US').waitFor();
      const [retry] = await Promise.all([
        a.waitForResponse(
          r =>
            r.url() === base + '/api/admin/translations/tasks' &&
            r.request().method() === 'POST',
        ),
        form
          .getByRole('button', { name: /重试此项|Retry this field/ })
          .press('Enter'),
      ]);
      assert.equal(retry.status(), 200, await retry.text());
      assert.equal(retry.request().postDataJSON().key, failed.key);
      await run(failed.batch, 'loop');
      await press(form, '刷新候选');
      await a.waitForFunction(() =>
        document
          .querySelector('[aria-label="候选 · en-US · 商品名称"]')
          ?.value.startsWith('Machine'),
      );
      assert.equal(
        (await db.translationTask.findUniqueOrThrow({ where: fieldKey })).state,
        'done',
      );
      assert.equal(await form.locator('#edit-price').inputValue(), '25');
      assert.equal(
        await form.locator('#edit-inventoryQuantity').inputValue(),
        '23',
      );
      await form
        .locator('summary')
        .filter({ hasText: /单项重译|retranslate/ })
        .press('Enter');
      const [sent] = await Promise.all([
        a.waitForResponse(
          r =>
            r.url() === base + '/api/admin/translations/tasks' &&
            r.request().method() === 'POST',
        ),
        form
          .getByRole('button', { name: /^(重译|Retranslate)/ })
          .first()
          .press('Enter'),
      ]);
      assert.equal(sent.status(), 200, await sent.text());
      assert.equal(sent.request().postDataJSON().fields.length, 1);
      await run((await sent.json())[0].batch);
      assert.equal(await db.product.count({ where: { sku } }), 1);
      const fresh = await ctx
        .browser()
        .newContext({ baseURL: base, storageState: await ctx.storageState() });
      await fresh.route('**/*', localOnly);
      const page = await fresh.newPage();
      await page.goto('/admin/products?id=' + id);
      await press(page, '编辑商品 陶瓷杯组');
      await press(page.getByRole('dialog'), '编辑译文');
      await page.getByLabel('译文语言').selectOption('ja-JP');
      const reopened = page.getByLabel('候选 · ja-JP · 商品名称', {
        exact: true,
      });
      assert.equal(await reopened.inputValue(), '手描きカップ');
      for (const width of [320, 1024, 1920]) {
        await page.setViewportSize({ width, height: 860 });
        await reopened.focus();
        const rect = await reopened.boundingBox();
        assert(
          rect.width > 80 && rect.x >= 0 && rect.x + rect.width <= width,
          JSON.stringify({ width, rect }),
        );
      }
      await fresh.close();
      const locked = await db.translationWork.findFirstOrThrow({
        where: { resource: 'product:' + id, locale: 'ja-JP', field: 'name' },
      });
      assert(locked.locked);
      assert.equal(locked.origin, 'manual');
      await a.goto('/admin/products');
      await setup('仅手动杯', randomUUID());
      await form
        .getByRole('switch', { name: /本次保存后自动翻译/ })
        .press('Space');
      const second = await save('保存草稿');
      assert.equal(
        await db.translationIntent.count({ where: { productId: second } }),
        0,
      );
      console.log(
        'D1: keyboard draft-only create/reset, 3 languages, locked Japanese, manual French, delayed worker, price/stock retained, one-field retry, guest isolation OK',
      );
    } finally {
      await new Promise(r => server.close(r));
    }
  });
};
