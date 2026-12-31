const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { run } = require('./translation-worker.cjs');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base) => {
  const locale = 'ja-JP',
    resource = 'module:late-spring';
  const modules = ['late-spring', 'late-summer'].map((id, order) => ({
    id,
    order,
    enabled: true,
    type: 'brand-showcase',
    config: {
      confirmed: true,
      title: order ? '六月海边' : '春天海边',
      linkUrl: '/products',
    },
  }));
  const active = await db.homeConfig.create({ data: { modules } });
  const calls = [];
  const server = require('node:http').createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    calls.push(JSON.parse(raw).text);
    if (calls.length === 1) {
      modules[0].config.title = '全新春天';
      await db.homeConfig.update({
        where: { id: active.id },
        data: {
          modules: [
            { ...modules[1], order: 0 },
            { ...modules[0], order: 1 },
          ],
        },
      });
    }
    res.end(
      JSON.stringify({ text: calls.length === 1 ? '古い春' : '新しい春' }),
    );
  });
  await new Promise((resolve, reject) =>
    server.on('error', reject).listen(35084, '127.0.0.1', resolve),
  );
  try {
    await adminSession(db, base, async ({ ctx }) => {
      const root = '/api/admin/translations';
      const row = async () => {
        const r = await ctx.request.get(
          root + '?kind=merch&scope=preparation&id=global&locale=' + locale,
        );
        assert.equal(r.status(), 200, await r.text());
        return (await r.json()).rows.find(
          r => r.resource === resource && r.field === 'title',
        );
      };
      const generate = async () => {
        const { key, revision } = await row(),
          batch = randomUUID();
        const r = await ctx.request.post(root + '/tasks', {
          data: { action: 'start', locale, batch, fields: [{ key, revision }] },
        });
        assert.equal(r.status(), 200, await r.text());
        await run(batch);
        return db.translationTask.findFirstOrThrow({ where: { batch, key } });
      };
      const old = await generate();
      assert.equal(
        old.error,
        'STALE',
        JSON.stringify([old.error, old.state, calls]),
      );
      assert.equal((await row()).candidate, '');
      await generate();
      assert.deepEqual(calls, ['春天海边', '全新春天']);
      assert.equal((await row()).candidate, '新しい春');
      console.log(
        'E2: reorder during worker call, stale result discarded, fresh candidate attached to original module ID OK',
      );
    });
  } finally {
    server.close();
  }
};
