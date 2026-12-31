const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { run } = require('./translation-worker.cjs');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base) => {
  const locale = 'ja-JP',
    resource = 'policy:store:help',
    calls = [];
  const copy = '<a href="https://example.invalid/guide">尺码指南</a>\n查看说明';
  const key = { locale: 'zh-CN', scope: 'store', slug: 'help' };
  const approval = {
    approved: [copy],
    draft: ['不应外发'],
    revision: 2,
    publishedVersion: 1,
    source: 'private-approval',
  };
  await db.serviceRelease.upsert({
    where: { scope_locale_slug: key },
    create: { ...key, ...approval },
    update: approval,
  });
  await db.footerContact.create({
    data: {
      type: 'email',
      label: 'Private contact',
      value: 'sample@example.invalid',
    },
  });
  const server = require('node:http').createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const body = JSON.parse(raw);
    calls.push(body);
    res.end(
      JSON.stringify({
        text: body.text
          .replace('尺码指南', 'サイズガイド')
          .replace('查看说明', '説明を見る'),
      }),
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
          root + '?kind=service&scope=preparation&id=global&locale=' + locale,
        );
        assert.equal(r.status(), 200);
        return (await r.json()).rows.find(r => r.resource === resource);
      };
      async function generate() {
        const { key, revision } = await row(),
          batch = randomUUID();
        const response = await ctx.request.post(root + '/tasks', {
          data: { action: 'start', locale, batch, fields: [{ key, revision }] },
        });
        assert.equal(response.status(), 200, await response.text());
        await run(batch);
        return db.translationTask.findFirstOrThrow({ where: { batch, key } });
      }
      const task = await generate();
      assert(!task.error, task.error);
      assert.deepEqual(calls, [{ locale, text: '⟦0⟧尺码指南⟦1⟧⟦2⟧查看说明' }]);
      assert.equal(
        (await row()).candidate,
        copy
          .replace('尺码指南', 'サイズガイド')
          .replace('查看说明', '説明を見る'),
      );
      assert.equal((await row()).published, false);
      await db.serviceRelease.create({
        data: {
          ...key,
          slug: 'faq',
          ...approval,
          approved: ['sample@example.invalid'],
        },
      });
      const q = await ctx.request.get(
        root + '?kind=service&scope=preparation&id=global&locale=' + locale,
      );
      const { key: field, revision } = (await q.json()).rows.find(
        r => r.resource === 'policy:store:faq',
      );
      const batch = randomUUID();
      const r = await ctx.request.post(root + '/tasks', {
        data: {
          action: 'start',
          locale,
          batch,
          fields: [{ key: field, revision }],
        },
      });
      assert.equal(r.status(), 200, await r.text());
      await run(batch);
      assert.equal(
        (await db.translationTask.findFirstOrThrow({ where: { batch } })).error,
        'INPUT',
      );
      assert.equal(calls.length, 1);
      console.log(
        'E3 worker: only masked approved help text, no URL, contact, profile or approval metadata; sensitive input blocked, draft only OK',
      );
    });
  } finally {
    server.close();
  }
};
