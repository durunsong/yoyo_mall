const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { createServer } = require('node:http');
const adminSession = require('./admin-session.cjs');
const { run: work } = require('./translation-worker.cjs');
const endpoint = '/api/admin/translations/tasks';
module.exports = async (db, base) =>
  adminSession(db, base, async ({ a, ctx, id, login, localOnly }) => {
    const p = await db.product.update({
      where: { id },
      data: {
        name: 'IKEA BILLY 书架',
        sku: 'case-oak',
        brand: 'Acme',
        description: '<b>Acme case-oak {{count}} 书架</b>',
        shortDesc: '销量',
        metaTitle: '标题',
        category: { update: { name: '书柜' } },
      },
    });
    const resource = 'product:' + id;
    const current = '/api/admin/translations?locale=en-US';
    const list = async () =>
      (await (await ctx.request.get(current)).json()).rows.filter(
        f => f.resource === resource,
      );
    const post = async (data, code = 200) => {
      if (data.action === 'run') {
        await work(data.batch);
        return db.translationTask.findMany({ where: { batch: data.batch } });
      }
      const r = await ctx.request.post(endpoint, { data });
      assert.equal(r.status(), code, await r.text());
      return r.json();
    };
    const guest = await a.context().browser().newContext({ baseURL: base });
    try {
      for (const method of ['get', 'post'])
        assert(
          [401, 403].includes((await guest.request[method](endpoint)).status()),
        );
    } finally {
      await guest.close();
    }
    const captured = [];
    let interrupt;
    const serviceCalls = [];
    const server = createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      const input = JSON.parse(body);
      if (req.url !== '/') {
        assert(['/fast', '/refine'].includes(req.url));
        assert(!req.headers.authorization);
        serviceCalls.push({ path: req.url, input });
        const { rows, target } = input;
        const { text, id } = rows[0];
        if (text.includes('限流')) {
          res.writeHead(429);
          return res.end();
        }
        if (text.includes('超时')) return setTimeout(() => res.end('{}'), 2200);
        const copy = text.includes('损坏')
          ? text.replace('⟦0⟧', '')
          : 'Translated ' + text;
        return res.end(
          JSON.stringify({
            target: text.includes('错语') ? 'ja-JP' : target,
            rows: text.includes('缺行') ? [] : [{ id, text: copy }],
            units: 12,
          }),
        );
      }
      captured.push(input);
      const { text, locale } = input;
      const first = captured.filter(c => c.text === text).length === 1;
      if (first && text === '销量') {
        res.writeHead(429);
        return res.end();
      }
      if (first && text.includes('⟦0⟧') && text.includes('⟦3⟧'))
        return res.end(JSON.stringify({ text: text.replace('⟦3⟧', '') }));
      if (first && text === '标题') {
        return setTimeout(() => res.end('{}'), 2100);
      }
      if (interrupt) {
        await interrupt();
        interrupt = null;
      }
      res.end(
        JSON.stringify({
          text: (locale === 'zh-CN' ? '中文 ' : 'English ') + text,
        }),
      );
    });
    await new Promise((ok, fail) =>
      server.on('error', fail).listen(35084, '127.0.0.1', ok),
    );
    try {
      await db.catalogTranslation.create({
        data: {
          resource,
          field: 'name',
          locale: 'en-US',
          sourceVersion: createHash('sha256')
            .update(JSON.stringify('旧书架'))
            .digest('hex'),
          text: 'Live',
          published: true,
        },
      });
      const locked = (await list()).find(r => r.field === 'name');
      assert(locked.locked);
      const unlock = await ctx.request.post('/api/admin/translations/review', {
        data: {
          locale: 'en-US',
          action: 'unlock',
          fields: [{ key: locked.key, revision: locked.revision }],
        },
      });
      assert.deepEqual((await unlock.json()).results, [{ key: locked.key }]);
      await a.goto('/admin/products?id=' + id);
      const btn = name => a.getByRole('button', { name, exact: true });
      await btn('编辑商品 ' + p.name).press('Enter');
      await btn('编辑译文').press('Enter');
      await a.getByLabel('商品名称 · en-US', { exact: true }).first().waitFor();
      const generate = () => btn(/Generate AI drafts|生成 AI 草稿/);
      await btn(/en-US.*4/).waitFor();
      assert.match(await generate().innerText(), /en-US.*4/);
      const creation = a.waitForRequest(
        r => r.url().endsWith(endpoint) && r.method() === 'POST',
      );
      const accepted = () =>
        a.waitForResponse(
          r =>
            r.url().endsWith(endpoint) &&
            r.request().method() === 'POST' &&
            r.ok(),
        );
      const started = accepted();
      await generate().press('Enter');
      const command = (await creation).postDataJSON();
      await started;
      await work(command.batch);
      await a.getByText(/1 succeeded · 3 failed|成功 1 · 失败 3/).waitFor();
      const tasks = () =>
        db.translationTask.findMany({ where: { batch: command.batch } });
      assert.deepEqual(
        (await tasks())
          .map(t => t.error)
          .filter(Boolean)
          .sort(),
        ['FORMAT', 'RATE_LIMIT', 'TIMEOUT'],
      );
      await post(command);
      assert.equal(captured.length, 4);
      assert.equal((await tasks()).length, 4);
      const first = (await list()).find(r => r.field === 'name');
      assert.equal(first.text, 'Live');
      assert.equal(first.candidate, 'English IKEA BILLY 书架');
      assert.equal(first.review, 'pending');
      const manual = (row, action, text) =>
        ctx.request.post(current, {
          data: { key: row.key, revision: row.revision, action, text },
        });
      assert.equal((await manual(first, 'publish')).status(), 409);
      assert.equal(
        (
          await manual(
            (await list()).find(f => f.field === 'shortDesc'),
            'draft',
            'Human',
          )
        ).status(),
        200,
      );
      await a.goto('/admin/translations');
      await Promise.all([accepted(), btn(/Retry failed|重试失败/).click()]);
      await work(command.batch);
      await a.getByText(/3 succeeded · 1 failed|成功 3 · 失败 1/).waitFor();
      assert.equal(captured.length, 6);
      const rows = await list();
      assert.equal(rows.find(f => f.field === 'shortDesc').candidate, 'Human');
      assert.equal(
        rows.find(f => f.field === 'description').candidate,
        'English ' + p.description,
      );
      assert.equal((await tasks()).find(t => t.field === 'name').attempts, 1);
      assert.equal(
        (await tasks()).find(t => t.field === 'shortDesc').error,
        'STALE',
      );
      await a.setViewportSize({ width: 390, height: 844 });
      const { user } = await (
        await ctx.request.get('/api/auth/session')
      ).json();
      await ctx.addCookies(
        ['locale', `locale-${user.id}`].map(name => ({
          name,
          url: base,
          value: 'zh-CN',
        })),
      );
      await a.goto('/admin/translations');
      await a
        .getByText(/筛选结果/)
        .first()
        .waitFor();
      await a
        .getByRole('searchbox', { name: /资源筛选|Filter resources/ })
        .fill('category:' + p.categoryId);
      await a
        .getByRole('combobox', { name: /目标语言|Target language/ })
        .selectOption('zh-CN');
      const [submitted] = await Promise.all([
        accepted(),
        btn(/zh-CN.*1/).click(),
      ]);
      await work(submitted.request().postDataJSON().batch);
      await a.getByText(/1 succeeded · 0 failed|成功 1 · 失败 0/).waitFor();
      assert.equal(captured.at(-1).locale, 'zh-CN');
      assert(
        await a.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      const row = (await (await ctx.request.get(current)).json()).rows.find(
        r => r.resource === 'category:' + p.categoryId,
      );
      const batch = randomUUID();
      const data = {
        action: 'start',
        batch,
        locale: 'en-US',
        fields: [{ key: row.key, revision: row.revision }],
      };
      await post(
        { ...data, fields: [{ key: 'a'.repeat(64), revision: row.revision }] },
        409,
      );
      await post(data);
      assert(
        (
          await (await ctx.request.get(endpoint + '?locale=en-US')).json()
        ).batches
          .flat()
          .some(t => t.batch === batch && t.state === 'queued'),
      );
      interrupt = () =>
        db.category.update({
          where: { id: p.categoryId },
          data: { name: '新书柜' },
        });
      const run = { action: 'run', batch, key: row.key, attempts: 0 };
      await post(run);
      await post(run);
      assert.equal(
        (await db.translationTask.findFirstOrThrow({ where: { batch } })).error,
        'STALE',
      );
      assert.equal(captured.length, 8);
      for (const input of captured) {
        assert.deepEqual(Object.keys(input).sort(), ['locale', 'text']);
        assert.doesNotMatch(
          JSON.stringify(input),
          /IKEA|BILLY|Acme|case-oak|count|<|>|Live|Human|@/,
        );
      }
      // A protected machine candidate created before lock-first preparation was introduced.
      await db.translationWork.update({
        where: {
          resource_field_locale: { resource, field: 'name', locale: 'en-US' },
        },
        data: { locked: true, revision: { increment: 1 } },
      });
      for (const action of ['approve', 'publish', 'unlock', 'publish']) {
        const { key, revision } = (await list()).find(r => r.field === 'name');
        const response = await ctx.request.post(
          '/api/admin/translations/review',
          { data: { locale: 'en-US', action, fields: [{ key, revision }] } },
        );
        const results = (await response.json()).results;
        if (
          action === 'publish' &&
          (await list()).find(r => r.field === 'name').candidate
        ) {
          assert.deepEqual(results, [{ key, error: 'LOCKED' }]);
          assert.equal(
            (await list()).find(r => r.field === 'name').text,
            'Live',
          );
        } else assert.deepEqual(results, [{ key }]);
      }
      assert.equal(
        (await list()).find(r => r.field === 'name').text,
        first.candidate,
      );
      await a.goto('/en-US/products');
      await a.goto('/zh-CN/products/' + id);
      assert.equal(captured.length, 8);
      await require('./translation-protection.cjs')({
        db,
        base,
        a,
        ctx,
        id,
        login,
        localOnly,
        post,
        interrupt: fn => {
          interrupt = fn;
        },
      });
      await require('./translation-memory.cjs')({
        db,
        base,
        a,
        ctx,
        post,
        captured,
        login,
        localOnly,
      });
      await require('./translation-services.cjs')({
        db,
        base,
        ctx,
        login,
        localOnly,
        post,
        serviceCalls,
      });
      console.log(
        'AI drafts: single product and category, two locales, masked only, no storefront calls, recovery, replay, 429, format, timeout, human edit, stale response and access OK',
      );
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
