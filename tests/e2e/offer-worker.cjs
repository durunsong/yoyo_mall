const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { run } = require('./translation-worker.cjs');
module.exports = async (db, base) => {
  const locale = 'ja-JP';
  const calls = [];
  const server = require('node:http').createServer(async (req, res) => {
    let text = '';
    for await (const part of req) text += part;
    const data = JSON.parse(text);
    calls.push(data);
    res.end(
      JSON.stringify({
        text: data.text.replace('使用', '利用').replace('订单', '注文'),
      }),
    );
  });
  await new Promise((resolve, reject) =>
    server.on('error', reject).listen(35084, '127.0.0.1', resolve),
  );
  try {
    await require('./admin-session.cjs')(db, base, async ({ ctx, id }) => {
      const copy = { title: '优惠', description: '说明', tag: '标签' };
      const coupon = await db.coupon.create({
        data: {
          name: 'Sample',
          code: 'SPRINGCOPY',
          type: 'FIXED_AMOUNT',
          value: 5,
          expiresAt: new Date(Date.now() + 600000),
          promotion: { products: [id], 'zh-CN': copy, 'en-US': copy },
        },
      });
      const couponId = coupon.id;
      const body =
        '<p>使用 {{code}} {{amount}} {{currency}} {{date}}</p>{{unsubscribe}}';
      const saved = await ctx.request.put('/api/admin/email/send', {
        data: {
          couponId,
          body,
          subject: '活动 {{title}}',
          revision: 0,
          locale: 'zh-CN',
        },
      });
      assert.equal(saved.status(), 200, await saved.text());
      const root = '/api/admin/translations';
      const row = async () => {
        const r = await ctx.request.get(
          root +
            '?kind=marketing&scope=preparation&id=' +
            couponId +
            '&locale=' +
            locale,
        );
        return (await r.json()).rows.find(r => r.field === 'body');
      };
      const batch = randomUUID();
      const { key, revision } = await row();
      const response = await ctx.request.post(root + '/tasks', {
        data: { action: 'start', locale, batch, fields: [{ key, revision }] },
      });
      assert.equal(response.status(), 200, await response.text());
      await run(batch);
      assert.deepEqual(calls, [
        { locale, text: '⟦0⟧使用 ⟦1⟧ ⟦2⟧ ⟦3⟧ ⟦4⟧⟦5⟧⟦6⟧' },
      ]);
      assert.equal((await row()).candidate, body.replace('使用', '利用'));
      assert.equal((await row()).published, false);
      const notice = async () =>
        (
          await (
            await ctx.request.get(
              root +
                '?kind=notice&scope=preparation&id=global&locale=' +
                locale,
            )
          ).json()
        ).rows.find(
          r => r.resource === 'notice:refund' && r.field === 'message',
        );
      const n = await notice(),
        job = randomUUID();
      const queued = await ctx.request.post(root + '/tasks', {
        data: {
          action: 'start',
          locale,
          batch: job,
          fields: [{ key: n.key, revision: n.revision }],
        },
      });
      assert.equal(queued.status(), 200, await queued.text());
      await run(job);
      assert.deepEqual(calls.slice(1), [
        { locale, text: '订单 #⟦0⟧ · ⟦1⟧ · ⟦2⟧' },
      ]);
      assert.equal(
        (await notice()).candidate,
        '注文 #{{order}} · {{title}} · {{amount}}',
      );
      console.log(
        'E5: worker received only masked order template; no customer or amount',
      );
      console.log(
        'E4: masked template only, no personal data, delivery tokens or audience; one candidate, no release OK',
      );
    });
  } finally {
    server.close();
  }
};
