const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { run } = require('./translation-worker.cjs');
const adminSession = require('./admin-session.cjs');
const budget = '/api/admin/translations/budget',
  tasks = '/api/admin/translations/tasks';
module.exports = async (db, base) => {
  await db.systemSettings.update({
    where: { id: 'global' },
    data: {
      languageDirectory: [
        { code: 'zh-CN', state: 'published' },
        { code: 'en-US', state: 'published', source: 'zh-CN' },
      ],
    },
  });
  await db.translationService.upsert({
    where: { locale_scope: { locale: 'en-US', scope: 'catalog' } },
    create: { locale: 'en-US', scope: 'catalog', mode: 'economy' },
    update: { mode: 'economy' },
  });
  await db.category.createMany({
    data: ['预算甲', '预算乙'].map(name => ({ name, slug: randomUUID() })),
  });
  await adminSession(db, base, async ({ a, ctx, login, localOnly }) => {
    const browser = ctx.browser();
    const other = await browser.newContext({ baseURL: base });
    await other.route('**/*', localOnly);
    const manager = await other.newPage();
    await login(manager, other, 'SUPER_ADMIN');
    const info = async () => (await other.request.get(budget)).json();
    const old = randomUUID();
    const previousMonth = new Date();
    previousMonth.setUTCDate(1);
    previousMonth.setUTCHours(0, 0, 0, -1);
    const original = await info();
    await db.translationUsage.create({
      data: {
        id: old,
        batch: old,
        key: old,
        lane: 'fast',
        locale: 'en-US',
        resource: 'trial:catalog',
        reserved: 100,
        state: 'unknown',
        period: previousMonth,
        expires: previousMonth,
      },
    });
    const initial = await info();
    assert.equal(initial.used.monthly, original.used.monthly);
    assert(initial.pending.some(p => p.batch === old && p.reserved === 100));
    const before = initial.used.monthly;
    const settings = {
      daily: initial.used.daily + 100,
      monthly: before + 100,
      concurrency: 2,
      revision: initial.budget?.revision ?? 0,
    };
    assert.equal(
      (await ctx.request.post(budget, { data: settings })).status(),
      403,
    );
    await manager.goto('/admin/translations');
    // A native summary can open before React hydrates its onToggle listener.
    await manager.getByText(/筛选结果|Matching fields/).first().waitFor();
    await manager
      .locator('summary:visible')
      .filter({ hasText: /翻译额度|Translation budget/ })
      .press('Enter');
    const save = async values => {
      for (const k of ['daily', 'monthly', 'concurrency'])
        await manager.locator(`input[name="${k}"]`).fill(String(values[k]));
      const [response] = await Promise.all([
        manager.waitForResponse(
          r => r.url() === base + budget && r.request().method() === 'POST',
        ),
        manager
          .getByRole('button', { name: /保存额度|Save budget/ })
          .press('Enter'),
      ]);
      assert.equal(response.status(), 200);
      await manager.getByText(/额度已保存|Budget saved/).waitFor();
    };
    await save(settings);
    assert.equal(
      (await other.request.post(budget, { data: settings })).status(),
      409,
    );
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto('/admin/translations');
    const batches = [];
    for (const name of ['预算甲', '预算乙']) {
      await a
        .getByRole('searchbox', { name: /资源筛选|Filter resources/ })
        .fill(name);
      await a
        .getByText(/(首次调用预估上限|First attempt estimate up to) 100 units/)
        .waitFor();
      const [reply] = await Promise.all([
        a.waitForResponse(
          r => r.url() === base + tasks && r.request().method() === 'POST',
        ),
        a
          .getByRole('button', { name: /Generate AI drafts|生成 AI 草稿/ })
          .press('Enter'),
      ]);
      assert.equal(reply.status(), 200, await reply.text());
      batches.push((await reply.json())[0].batch);
    }
    const select = { batch: { in: batches } };
    const list = () => db.translationTask.findMany({ where: select });
    assert.equal(
      (
        await other.request.post(tasks, {
          data: { action: 'pause', batch: batches[0] },
        })
      ).status(),
      409,
    );
    const act = async (page, name) => {
      const [reply] = await Promise.all([
        page.waitForResponse(
          r => r.url() === base + tasks && r.request().method() === 'POST',
        ),
        page.getByRole('button', { name }).first().press('Enter'),
      ]);
      assert.equal(reply.status(), 200, await reply.text());
    };
    await act(a, /提高优先级|Raise priority/);
    assert((await list()).some(t => t.priority === 20));
    await act(a, /暂停批次|Pause batch/);
    await act(a, /恢复批次|Resume batch/);
    const calls = [];
    const server = require('node:http').createServer(async (req, res) => {
      let body = '';
      for await (const part of req) body += part;
      const {
        target,
        rows: [{ id, text }],
      } = JSON.parse(body);
      calls.push(id);
      res.end(
        JSON.stringify({
          target,
          rows: [{ id, text: 'Budget ' + text }],
          units: 7,
        }),
      );
    });
    await new Promise((resolve, reject) =>
      server.on('error', reject).listen(35084, '127.0.0.1', resolve),
    );
    try {
      await Promise.all(batches.map(batch => run(batch)));
      assert.equal(calls.length, 1);
      const rows = await list();
      const held = rows.find(t => t.paused);
      const done = rows.find(t => t.state === 'done');
      assert.equal(held.error, 'BUDGET');
      assert.equal(done.usageUnits, 7);
      const status = await info();
      assert.equal(status.used.monthly, before + 7);
      assert.equal(
        (
          await other.request.post(
            '/api/admin/translations/services?locale=en-US',
            { data: { action: 'trial', scope: 'catalog' } },
          )
        ).status(),
        429,
      );
      const fresh = await browser.newContext({
        baseURL: base,
        storageState: await ctx.storageState(),
      });
      await fresh.route('**/*', localOnly);
      const page = await fresh.newPage();
      await page.goto('/admin/translations');
      await page.reload();
      await page.getByText(/额度不足|Budget unavailable/).waitFor();
      await page.getByText(/(实耗|Actual) 7 units/).waitFor();
      await save({
        ...settings,
        daily: settings.daily + 100,
        monthly: settings.monthly + 100,
      });
      await act(page, /恢复批次|Resume batch/);
      const where = { batch_key: { batch: held.batch, key: held.key } };
      await db.translationTask.update({
        where,
        data: { updatedAt: new Date(0) },
      });
      await page.reload();
      await page.getByText(/任务停滞|Task stalled/).waitFor();
      await db.translationTask.update({
        where,
        data: {
          state: 'failed',
          receipt: 'rejected',
          error: 'RATE_LIMIT',
          attempts: 1,
        },
      });
      await page.reload();
      await act(page, /重试此项|Retry this field/);
      await run(held.batch);
      await run(done.batch);
      assert.deepEqual(calls, [done.key, held.key]);
      assert((await list()).every(t => t.state === 'done'));
      assert.equal((await info()).used.monthly, before + 14);
      assert.equal(
        (
          await fresh.request.post(tasks, {
            data: { action: 'retry', batch: done.batch, key: done.key },
          })
        ).status(),
        409,
      );
      assert.equal(
        await db.adminAudit.count({ where: { action: 'translation.budget' } }),
        2,
      );
      await fresh.close();
      await other.close();
      console.log(
        'C4: shared cap, two workers, trial, priority, pause, refresh, stale admin, stall, single retry and receipts OK',
      );
    } finally {
      await new Promise(r => server.close(r));
    }
  });
};
