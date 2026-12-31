const assert = require('node:assert/strict');
const { run } = require('./translation-worker.cjs');
// This queue is created by a different operator; distinguish its traffic by task key.
async function enqueue(page, db, base) {
  await page.goto('/admin/translations');
  await page
    .getByText(/Filtered|筛选结果|matching/i)
    .first()
    .waitFor();
  await page
    .getByRole('searchbox', { name: /资源筛选|Filter resources/ })
    .fill('压测样本');
  await page
    .getByRole('combobox', { name: /目标语言|Target language/ })
    .selectOption('en-US');
  await page.getByRole('button', { name: /en-US.*(30|65)$/ }).waitFor();
  const [r] = await Promise.all([
    page.waitForResponse(
      r =>
        r.url() === base + '/api/admin/translations/tasks' &&
        r.request().method() === 'POST',
    ),
    page
      .getByRole('button', { name: /Generate AI drafts|生成 AI 草稿/ })
      .press('Enter'),
  ]);
  assert.equal(r.status(), 200);
  const { batch } = r.request().postDataJSON();
  const keys = new Set(
    (await db.translationTask.findMany({ where: { batch } })).map(t => t.key),
  );
  assert.equal(keys.size, 65);
  return { batch, keys };
}
module.exports = async (page, db, base) => {
  const { batch, keys } = await enqueue(page, db, base);
  const counter = { calls: 0, background: 0, limited: 0, disabled: false };
  let gate,
    started,
    worker,
    waiting = 0;
  const server = require('node:http').createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const { target, rows } = JSON.parse(body);
    if (keys.has(rows[0].id)) {
      counter.background++;
      if (!counter.limited) {
        counter.limited++;
        res.writeHead(429);
        return res.end();
      }
      if (gate) {
        waiting++;
        started();
        await gate.promise;
        waiting--;
      }
    } else counter.calls++;
    if (counter.disabled) {
      res.writeHead(503);
      return res.end();
    }
    res.end(
      JSON.stringify({
        target,
        rows: rows.map(({ id, text }) => ({ id, text: 'Draft ' + text })),
        units: 1,
      }),
    );
  });
  await new Promise((ok, fail) =>
    server.on('error', fail).listen(35084, '127.0.0.1', ok),
  );
  async function block() {
    gate = Promise.withResolvers();
    const ready = Promise.withResolvers();
    started = ready.resolve;
    worker = run(batch);
    await Promise.race([
      ready.promise,
      worker.then(() => assert.fail('No background worker reached the gate')),
    ]);
  }
  async function release(stage) {
    const queued = await db.translationTask.count({
      where: { batch, state: 'queued' },
    });
    assert(queued > 0 && gate && waiting > 0);
    assert.equal(counter.limited, 1);
    console.log(stage, 'completed before gateway release', {
      queued,
      waiting,
      ...counter,
    });
    gate.resolve();
    gate = null;
    await worker;
  }
  async function close() {
    gate?.resolve();
    gate = null;
    await worker;
    server.closeAllConnections();
    server.close();
  }
  return { counter, batch, block, release, close };
};
