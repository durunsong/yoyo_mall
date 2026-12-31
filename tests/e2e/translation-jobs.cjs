const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const adminSession = require('./admin-session.cjs');
const endpoint = '/api/admin/translations/tasks';
module.exports = async (db, base) => {
  const { worker, run } = require('./translation-worker.cjs');
  const { once } = require('node:events');
  const { chromium } = require('playwright');
  let session, held, limited;
  const batches = [];
  const locales = ['en-US', 'ja-JP'];
  const previous = (
    await db.systemSettings.findUniqueOrThrow({ where: { id: 'global' } })
  ).languageDirectory;
  await db.systemSettings.update({
    where: { id: 'global' },
    data: {
      languageDirectory: [
        { code: 'zh-CN', state: 'published' },
        { code: 'en-US', state: 'published', source: 'zh-CN' },
        { code: 'ja-JP', state: 'draft', source: 'zh-CN' },
      ],
    },
  });
  const categories = Array.from({ length: 65 }, (_, i) => ({
    id: randomUUID(),
    name: '任务样本' + i,
    slug: randomUUID(),
  }));
  await db.category.createMany({ data: categories });
  for (const locale of locales)
    await db.translationService.upsert({
      where: { locale_scope: { locale, scope: 'catalog' } },
      create: { locale, scope: 'catalog', mode: 'economy' },
      update: { mode: 'economy', revision: { increment: 1 } },
    });
  await adminSession(db, base, async ({ a, ctx }) => {
    session = await ctx.storageState();
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto('/admin/translations');
    await a
      .getByText(/Filtered|筛选结果|matching/i)
      .first()
      .waitFor();
    await a
      .getByRole('searchbox', { name: /资源筛选|Filter resources/ })
      .fill('任务样本');
    for (const locale of locales) {
      await a
        .getByRole('combobox', { name: /目标语言|Target language/ })
        .selectOption(locale);
      const submit = a.getByRole('button', {
        name: /Generate AI drafts|生成 AI 草稿/,
      });
      await a
        .getByRole('button', { name: new RegExp(locale + '.*(30|65)$') })
        .waitFor();
      const response = a.waitForResponse(
        r => r.url() === base + endpoint && r.request().method() === 'POST',
      );
      const [reply] = await Promise.all([response, submit.press('Enter')]);
      assert.equal(reply.status(), 200);
      const request = reply.request().postDataJSON();
      assert.equal(
        request.fields.length,
        65,
        'must queue the entire filtered selection',
      );
      batches.push(request.batch);
      const duplicate = await ctx.request.post(endpoint, {
        data: { ...request, batch: randomUUID() },
      });
      assert.equal(duplicate.status(), 200);
      assert.equal((await duplicate.json())[0].batch, request.batch);
      assert.equal(
        (
          await ctx.request.post(endpoint, {
            data: {
              action: 'run',
              batch: request.batch,
              key: request.fields[0].key,
              attempts: 0,
            },
          })
        ).status(),
        400,
      );
      const pause = a.getByRole('button', { name: /Pause batch|暂停批次/ });
      await pause.press('Enter');
      await a.getByRole('button', { name: /Resume batch|恢复批次/ }).waitFor();
      assert(
        await a.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
  });
  const select = { batch: { in: batches } };
  const tasks = () =>
    db.translationTask.findMany({ where: select, orderBy: { key: 'asc' } });
  assert.equal((await tasks()).length, 130);
  const trigger = authorization =>
    fetch(base + '/api/internal/translation-jobs', {
      method: 'POST',
      headers: authorization ? { authorization } : {},
    });
  assert.equal((await trigger()).status, 401);
  assert.equal((await trigger('Bearer ' + randomUUID())).status, 401);
  const authorized = () =>
    trigger('Bearer ' + process.env.YOYO_TRANSLATION_TRIGGER);
  const paused = await authorized();
  assert.equal(paused.status, 200);
  assert((await tasks()).every(t => t.paused && t.attempts === 0));
  const { request } = require('playwright');
  const operator = await request.newContext({
    baseURL: base,
    storageState: session,
  });
  const resume = async batch =>
    assert.equal(
      (
        await operator.post(endpoint, { data: { action: 'resume', batch } })
      ).status(),
      200,
    );
  await resume(batches[0]);
  const first = worker(batches[0], 'hold');
  const [before] = await once(first, 'message');
  const stop = async child => {
    const exit = once(child, 'exit');
    child.kill('SIGKILL');
    await exit;
  };
  await stop(first);
  const expire = key =>
    db.translationTask.updateMany({
      where: { key, state: 'running' },
      data: { expires: new Date(0) },
    });
  await expire(before.key);
  const initial = (await tasks()).find(t => t.key === before.key);
  const [edited, locked, throttle] = (await tasks()).filter(
    t => t.batch === batches[1] && t.resource !== initial.resource,
  );
  await db.category.update({
    where: { id: edited.resource.split(':')[1] },
    data: { name: '已经改变' },
  });
  await db.translationWork.create({
    data: {
      resource: locked.resource,
      field: locked.field,
      locale: locked.locale,
      sourceVersion: locked.sourceVersion,
      liveVersion: 'unchanged',
      draft: '人工保留',
      locked: true,
      operator: locked.operator,
      state: 'draft',
    },
  });
  limited = throttle.key;
  const calls = new Map();
  let sent;
  const reached = new Promise(resolve => {
    sent = resolve;
  });
  const server = require('node:http').createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const {
      target,
      rows: [{ id, text }],
    } = JSON.parse(body);
    calls.set(id, (calls.get(id) ?? 0) + 1);
    if (!held && id !== before.key) {
      held = id;
      sent();
      return;
    }
    if (id === limited) {
      res.writeHead(429);
      return res.end();
    }
    res.end(
      JSON.stringify({
        target,
        rows: [{ id, text: 'Translated ' + text }],
        units: 5,
      }),
    );
  });
  await new Promise((resolve, reject) =>
    server.on('error', reject).listen(35084, '127.0.0.1', resolve),
  );
  try {
    const second = worker(batches[0]);
    await Promise.race([
      reached,
      once(second, 'exit').then(() => {
        throw Error('worker stopped before send');
      }),
    ]);
    await stop(second);
    await expire(held);
    await resume(batches[1]);
    const response = await authorized();
    assert.equal(response.status, 200);
    assert((await response.json()).processed > 0);
    const both = () =>
      Promise.all([run(undefined, 'loop'), run(undefined, 'loop')]);
    await both();
    for (let i = 0; i < 3; i++) {
      const item = (await tasks()).find(t => t.key === limited);
      if (item.state === 'failed') break;
      assert.equal(item.error, 'RATE_LIMIT');
      assert(item.nextAttempt > item.updatedAt);
      await db.translationTask.updateMany({
        where: { key: limited },
        data: { nextAttempt: new Date(0) },
      });
      await run(item.batch);
    }
    const done = await tasks();
    assert.equal(done.find(t => t.key === held).receipt, 'unknown');
    assert.equal(done.find(t => t.key === held).error, 'UNKNOWN');
    assert.equal(done.find(t => t.key === before.key).attempts, 2);
    assert.equal(done.find(t => t.key === limited).attempts, 3);
    assert.equal(done.find(t => t.key === limited).state, 'failed');
    assert.equal(done.find(t => t.key === locked.key).error, 'STALE');
    assert.equal(
      done.filter(t => t.resource === edited.resource && t.error === 'STALE')
        .length,
      2,
    );
    assert.equal(done.filter(t => t.state === 'done').length, 125);
    assert.equal(
      await db.translationWork.count({
        where: {
          state: 'pending',
          resource: { in: categories.map(c => 'category:' + c.id) },
        },
      }),
      125,
    );
    assert.equal(
      await db.translationWork.count({
        where: { draft: '人工保留', locked: true, resource: locked.resource },
      }),
      1,
    );
    assert.equal(
      await db.catalogTranslation.count({
        where: { resource: { in: categories.map(c => 'category:' + c.id) } },
      }),
      0,
    );
    await both();
    const { promisify } = require('node:util');
    const { stdout } = await promisify(require('node:child_process').execFile)(
      process.execPath,
      ['--require', 'tsx/cjs', 'scripts/translation-worker.ts'],
    );
    assert.equal(JSON.parse(stdout).processed, 0);
    assert.equal(calls.size, 127);
    for (const [key, count] of calls)
      assert.equal(count, key === limited ? 3 : 1);
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
      const page = await browser.newPage({
        baseURL: base,
        storageState: session,
        viewport: { width: 390, height: 844 },
      });
      await page.route('**/*', r =>
        new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
      );
      await page.goto('/admin/translations');
      await page
        .getByText(/Unknown receipt|回执待核实/)
        .first()
        .waitFor({ timeout: 10000 });
      await page
        .getByText(/65 total|共 65/)
        .first()
        .waitFor();
    } finally {
      await browser.close();
    }
    console.log(
      'C2: 65 × 2, closed browser, denied trigger, pause/resume, kill before/after send, two processes, stale/lock, 429 cap, 125 pending and no duplicate sends OK',
    );
  } finally {
    server.closeAllConnections();
    server.close();
    await operator.dispose();
    await db.systemSettings.update({
      where: { id: 'global' },
      data: {
        languageDirectory: previous ?? require('@prisma/client').Prisma.DbNull,
      },
    });
  }
};
