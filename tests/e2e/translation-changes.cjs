const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base) =>
  adminSession(db, base, async ({ a, ctx, id: liveId }) => {
    const locales = ['en-US', 'ja-JP'];
    const languages = [
      { code: 'zh-CN', state: 'published' },
      ...locales.map(code => ({
        code,
        state: code === 'en-US' ? 'published' : 'draft',
        source: 'zh-CN',
        autoTranslate: true,
      })),
      {
        code: 'fr-FR',
        state: 'disabled',
        source: 'zh-CN',
        autoTranslate: true,
      },
    ];
    await db.systemSettings.update({
      where: { id: 'global' },
      data: { languageDirectory: languages },
    });
    for (const locale of locales)
      await db.translationService.upsert({
        where: { locale_scope: { locale, scope: 'catalog' } },
        create: { locale, scope: 'catalog', mode: 'economy' },
        update: { mode: 'economy' },
      });
    for (const countryCode of ['AU', 'IE'])
      await db.marketConfig.upsert({
        where: { countryCode },
        create: { countryCode, countryName: countryCode, languages: ['en-US'] },
        update: { languages: ['en-US'] },
      });
    const category = await db.category.create({
      data: { name: '准备样本', slug: randomUUID() },
    });
    const sku = randomUUID();
    const input = {
      name: '隔离茶杯',
      price: 12,
      sku,
      categoryId: category.id,
      status: 'DRAFT',
      description: '陶瓷',
      images: [{ url: 'https://example.invalid/one.png', alt: '杯底' }],
    };
    const response = await ctx.request.post('/api/products', { data: input });
    assert.equal(response.status(), 201, await response.text());
    const { data: product } = await response.json();
    const { id } = product;
    const scoped = () =>
      ctx.request
        .get('/api/admin/translations/tasks?locale=en-US&productId=' + id)
        .then(r => r.json());
    const saved = await scoped();
    assert.equal(
      saved.pendingIntents,
      1,
      'one durable intent per target, not per market',
    );

    const { run } = require('./translation-worker.cjs');
    const submit = async (data, status = 200) => {
      const r = await ctx.request.post('/api/admin/translations/tasks', {
        data,
      });
      assert.equal(r.status(), status, await r.text());
      return r.json();
    };
    const tasks = () =>
      db.translationTask.findMany({ where: { productId: id } });
    const intents = () =>
      db.translationIntent.count({ where: { productId: id } });
    const scan =
      '/api/admin/translations?locale=en-US&scope=preparation&kind=product&id=' +
      id;
    const fields = async () =>
      (await (await ctx.request.get(scan)).json()).rows;
    const patch = async (data, expected = 200) => {
      const r = await ctx.request.patch('/api/products/' + id, { data });
      assert.equal(r.status(), expected, await r.text());
    };
    assert.equal(await intents(), 2);
    assert.equal((await tasks()).length, 0);
    // A deferred constraint fails at commit, after the document and intent have been written.
    await db.$executeRawUnsafe(
      `CREATE FUNCTION reject_intent() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test rollback'; END $$`,
    );
    await db.$executeRawUnsafe(
      `CREATE CONSTRAINT TRIGGER reject_intent AFTER INSERT ON translation_intents DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reject_intent()`,
    );
    await patch({ description: '应回滚' }, 500);
    await db.$executeRawUnsafe(
      'DROP TRIGGER reject_intent ON translation_intents',
    );
    assert.equal(
      (await db.product.findUniqueOrThrow({ where: { id } })).description,
      input.description,
    );
    assert.equal(await intents(), 2);
    const image = {
      id: product.images[0].id,
      url: 'https://example.invalid/two.png',
      alt: '杯底',
    };
    await patch({ description: '陶瓷', price: 13, images: [image] });
    assert.equal(await intents(), 2);
    const exec = require('node:util').promisify(
      require('node:child_process').execFile,
    );
    await exec(
      process.execPath,
      ['--require', 'tsx/cjs', 'scripts/translation-worker.ts'],
      {
        env: { ...process.env, YOYO_TRANSLATION_AUTOMATIC: 'off' },
      },
    );
    assert.equal((await scoped()).pendingIntents, 1);
    assert.equal((await tasks()).length, 0);
    // Interrupt expansion, not saving. No task or duplicate enqueue survives the failed transaction.
    await db.$executeRawUnsafe(
      'CREATE TRIGGER reject_task AFTER INSERT ON translation_tasks FOR EACH ROW EXECUTE FUNCTION reject_intent()',
    );
    await run();
    assert.equal((await scoped()).failedAttempts, 1);
    assert.equal((await tasks()).length, 0);
    await db.$executeRawUnsafe('DROP TRIGGER reject_task ON translation_tasks');
    await db.translationIntent.updateMany({
      where: { productId: id },
      data: { retryAt: new Date(0) },
    });
    let hold = true,
      release,
      signal;
    const waiting = new Promise(resolve => {
      signal = resolve;
    });
    const server = require('node:http').createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      const { target, rows } = JSON.parse(body);
      const finish = () =>
        res.end(
          JSON.stringify({
            target,
            rows: rows.map(r => ({ ...r, text: 'Prepared ' + r.text })),
            units: 5,
          }),
        );
      if (hold) {
        hold = false;
        release = finish;
        signal(rows[0].id);
      } else finish();
    });
    await new Promise((resolve, reject) =>
      server.on('error', reject).listen(35084, '127.0.0.1', resolve),
    );
    try {
      const working = run();
      await Promise.race([
        waiting,
        working.then(() => {
          throw Error('no request');
        }),
      ]);
      await patch({ inventoryQuantity: 18 });
      assert.equal(
        (await db.inventory.findUniqueOrThrow({ where: { productId: id } }))
          .quantity,
        18,
      );
      assert.equal(await intents(), 2);
      release();
      await working;
      const first = await tasks();
      assert.deepEqual(first.map(t => t.field).sort(), [
        'alt',
        'alt',
        'description',
        'description',
        'name',
        'name',
      ]);
      assert(
        first.every(t => t.state === 'done'),
        JSON.stringify(first.map(t => [t.field, t.error])),
      );
      assert.equal((await scoped()).pendingIntents, 0);
      await patch({ description: '手工陶瓷' });
      await patch({ description: '手工陶瓷' });
      await run();
      const increment = async prior =>
        (await tasks()).filter(t => !prior.some(p => p.batch === t.batch));
      const descriptions = await increment(first);
      assert.deepEqual(
        descriptions.map(t => t.field),
        ['description', 'description'],
      );
      assert(descriptions.every(t => t.state === 'done'));
      const before = await tasks();
      await patch({ images: [{ ...image, alt: '彩绘杯底' }] });
      await run();
      assert.deepEqual(
        (await increment(before)).map(t => t.field),
        ['alt', 'alt'],
      );
      // A replay carries the same operation UUID. A second intentional request has another UUID.
      const redo = async (field = 'description') => {
        const { key, revision } = (await fields()).find(f => f.field === field);
        return {
          action: 'start',
          productId: id,
          locale: 'en-US',
          batch: randomUUID(),
          retranslate: true,
          fields: [{ key, revision }],
        };
      };

      const op = await redo();
      await submit(op);
      await run(op.batch);
      await submit(op);
      assert.equal(
        await db.translationTask.count({ where: { batch: op.batch } }),
        1,
      );
      const next = await redo();
      await submit(next);
      assert.notEqual(next.batch, op.batch);
      hold = true;
      const sent = new Promise(resolve => {
        signal = resolve;
      });
      const late = run(next.batch);
      await Promise.race([
        sent,
        late.then(() => {
          throw Error('no retranslation');
        }),
      ]);
      await patch({ description: '新原文' });
      release();
      await late;
      assert.equal(
        (
          await db.translationTask.findFirstOrThrow({
            where: { batch: next.batch },
          })
        ).error,
        'STALE',
      );
      const manual = async () => {
        const { key, revision } = (await fields()).find(
          f => f.field === 'name',
        );
        const r = await ctx.request.post(scan, {
          data: { action: 'draft', text: 'Manual cup', key, revision },
        });
        assert.equal(r.status(), 200, await r.text());
      };
      await manual();
      await submit(await redo('name'), 409);
      await patch({ name: '新茶杯' });
      await run();
      assert.equal(
        (await tasks()).filter(t => t.field === 'name' && t.locale === 'en-US')
          .length,
        1,
      );
      assert.equal(
        (await fields()).find(f => f.field === 'name').candidate,
        'Manual cup',
      );
      const bulk = async data => {
        const r = await ctx.request.post('/api/products/bulk', { data });
        assert.equal(r.status(), 200, await r.text());
        return r.json();
      };
      const file = await bulk({ action: 'export', productIds: [id] });
      Object.assign(file.rows[0], { operation: 'create', sku: randomUUID() });
      delete file.rows[0].revision;
      assert.equal(
        (await bulk({ action: 'preview', file })).results[0].status,
        'create',
      );
      const clone = (await bulk({ action: 'confirm', file })).results[0]
        .productId;
      assert(clone && clone !== id);
      assert.equal(
        (await bulk({ action: 'confirm', file })).results[0].status,
        'replayed',
      );
      assert.equal(
        await db.translationIntent.count({ where: { productId: clone } }),
        2,
      );
      assert.equal(
        await db.translationTask.count({ where: { productId: clone } }),
        0,
      );
      await run();
      assert(
        (await db.translationTask.count({
          where: { productId: clone, state: 'done' },
        })) > 0,
      );
      const disabled = languages.map(l => ({ ...l, autoTranslate: false }));
      await db.systemSettings.update({
        where: { id: 'global' },
        data: { languageDirectory: disabled },
      });
      const count = await intents();
      await patch({ description: '手工处理' });
      assert.equal(await intents(), count);
      await manual();
      console.log(
        'C3 AC1–3 transaction rollback, restart, held transport, field deltas, locked, late, copy and replay OK',
      );
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await db.systemSettings.update({
      where: { id: 'global' },
      data: { languageDirectory: languages },
    });
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto('/admin/products');
    const dialog = a.getByRole('dialog');
    const press = (root, name) =>
      root.getByRole('button', { name, exact: true }).press('Enter');
    await press(a, '添加商品');
    await dialog.locator('#add-name').fill('草稿键盘');
    await dialog.locator('#add-sku').fill(randomUUID());
    await dialog.locator('#add-price').fill('55');
    await dialog.locator('#add-category').click();
    await a.getByRole('option', { name: '准备样本' }).click();
    const [created] = await Promise.all([
      a.waitForResponse(
        r =>
          r.url() === base + '/api/products' && r.request().method() === 'POST',
      ),
      press(dialog, '保存草稿'),
    ]);
    assert.equal(created.status(), 201, await created.text());
    const { data: draft } = await created.json();
    assert.equal(draft.status, 'DRAFT');
    const fresh = await a
      .context()
      .browser()
      .newContext({ baseURL: base, storageState: await ctx.storageState() });
    const check = await fresh.request.get(
      '/api/admin/translations/tasks?locale=en-US&productId=' + draft.id,
    );
    assert.equal((await check.json()).pendingIntents, 1);
    await fresh.close();
    await a.goto('/admin/products?id=' + draft.id);
    await press(a, '编辑商品 草稿键盘');
    assert.equal(await dialog.locator('#edit-name').inputValue(), '草稿键盘');
    await press(dialog, '编辑译文');
    assert.equal(await dialog.getByLabel('译文语言').inputValue(), 'en-US');
    const generate = dialog.getByRole('button', {
      name: /Generate AI drafts|生成 AI 草稿/,
    });
    await generate.and(dialog.locator('button:enabled')).waitFor();
    const [started] = await Promise.all([
      a.waitForResponse(
        r =>
          r.url() === base + '/api/admin/translations/tasks' &&
          r.request().method() === 'POST',
      ),
      generate.press('Enter'),
    ]);
    assert.equal(started.status(), 200, await started.text());
    await submit(started.request().postDataJSON());
    await a.goto('/admin/products?id=' + liveId);
    await press(a, '编辑商品 A');
    await press(dialog, '编辑在售文案草稿');
    await dialog.getByLabel('草稿名称').fill('未公开的新名称');
    await press(dialog, '保存草稿');
    await dialog.getByText('原文草稿已保存，线上内容未变。').waitFor();
    const live = await db.product.findUniqueOrThrow({ where: { id: liveId } });
    assert.equal(live.name, 'A');
    assert.equal(live.status, 'PUBLISHED');
    assert.equal(
      (
        await db.productCopyDraft.findUniqueOrThrow({
          where: { productId: liveId },
        })
      ).name,
      '未公开的新名称',
    );
    for (const lang of ['en-US', 'zh-CN']) {
      await a.goto('/' + lang + '/products/' + liveId);
      await a
        .getByRole('heading', { name: 'A', exact: true })
        .first()
        .waitFor();
      assert(!(await a.locator('body').innerText()).includes('未公开的新名称'));
    }
    console.log(
      'C3 narrow keyboard save/reopen, submit/replay, isolated live copy, zh/en storefront OK',
    );
  });
