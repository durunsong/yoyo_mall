const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const http = require('node:http');
const { createPrisma } = require('../../prisma/client.cjs');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_mail_test');
assert.equal(process.env.YOYO_MAIL_TEST, '1');
assert.ok(!process.env.RESEND_API_KEY);
const db = createPrisma(),
  base = 'http://127.0.0.1:35028';
const inbox = new Map(),
  calls = [];
const server = http.createServer(async (req, res) => {
  if (req.method === 'GET')
    return res.writeHead(inbox.has(req.url) ? 200 : 404).end();
  let body = '';
  for await (const part of req) body += part;
  const mail = JSON.parse(body);
  const first = !calls.includes(mail.to);
  calls.push(mail.to);
  if (mail.to.startsWith('retry') && first) return res.writeHead(422).end();
  inbox.set(req.url, mail);
  if (mail.to.startsWith('late')) return setTimeout(() => res.end(), 2200);
  res.end();
});
async function run() {
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(35085, '127.0.0.1', resolve),
  );
  await require('./admin-session.cjs')(
    db,
    base,
    async ({ a, ctx, id, localOnly, login }) => {
      const market = await db.marketConfig.create({
        data: {
          countryCode: 'US',
          countryName: 'USA',
          currency: 'USD',
          languages: ['zh-CN', 'en-US'],
          taxRate: 0,
          dutyRate: 0,
          insuranceRate: 0,
          quoteTtlSeconds: 300,
          shippingZones: { create: { name: 'US', code: 'US', baseFee: 0 } },
        },
      });
      const copy = title => ({ title, tag: 'Tag', description: 'Description' });
      const coupon = await db.coupon.create({
        data: {
          code: 'WINTER',
          name: 'Winter',
          type: 'FIXED_AMOUNT',
          value: 5,
          minimumAmount: 20,
          usageLimit: 10,
          currency: 'USD',
          marketId: market.id,
          startsAt: new Date(Date.now() - 60000),
          expiresAt: new Date(Date.now() + 600000),
          promotion: {
            products: [id],
            'en-US': copy('Winter offer'),
            'zh-CN': copy('冬季优惠'),
          },
        },
      });
      const group = await db.audienceGroup.create({
        data: {
          name: 'Winter group',
          filter: { tag: 'Winter', country: 'US' },
        },
      });
      const tokens = {};
      for (const [name, locale] of [
        ['buyer', 'en-US'],
        ['retry', 'zh-CN'],
        ['late', 'en-US'],
        ['leave', 'zh-CN'],
      ]) {
        const email = name + '@example.invalid';
        tokens[name] = randomUUID();
        await db.user.create({
          data: {
            email,
            marketing: { create: { country: 'US', locale, tags: ['Winter'] } },
          },
        });
        await db.newsletterSubscriber.create({
          data: {
            email,
            status: 'ACTIVE',
            confirmedAt: new Date(),
            unsubscribeToken: tokens[name],
          },
        });
      }
      const url = '/api/admin/email/send';
      const post = async data => ctx.request.post(url, { data });
      await ctx.addCookies([{ name: 'locale', value: 'en-US', url: base }]);
      await a.goto('/admin/newsletter');
      await a.getByRole('tab', { name: '营销活动' }).click();
      await a.getByRole('link', { name: /新建活动/ }).press('Enter');
      await a.waitForURL('**/admin/email');
      await a.locator('[name=offer]').selectOption(coupon.id);
      await a.locator('[name=group]').selectOption(group.id);
      const click = async name => {
        const done = a.waitForResponse(
          r => r.url() === base + url && r.request().method() === 'POST',
        );
        await a.getByRole('button', { name, exact: true }).press('Enter');
        const result = await done;
        assert.equal(
          result.status(),
          200,
          JSON.stringify((await result.json()).error),
        );
        return result;
      };
      const preview = await click('Save and preview');
      const draft = preview.request().postDataJSON();
      const campaign = draft.id;
      assert.equal((await preview.json()).data.count, 4);
      await a
        .getByText('Your offer: Winter offer', { exact: false })
        .first()
        .waitFor();
      const broken = structuredClone(draft);
      broken.id = randomUUID();
      broken.input.templates['zh-CN'].body = '{{code}}';
      assert.match(
        (await (await post(broken)).json()).error,
        /zh-CN: .*currency/,
      );
      delete broken.input.templates['zh-CN'];
      assert.match(
        (await (await post(broken)).json()).error,
        /zh-CN: TEMPLATE_REQUIRED/,
      );
      const first = await db.campaignDelivery.findFirstOrThrow({
        where: { campaignId: campaign },
        orderBy: { id: 'asc' },
      });
      const send = { action: 'send', id: campaign, first: first.id };
      assert.equal((await post(send)).status(), 409);
      assert.equal(calls.length, 0);
      const unsubscribe = async name => {
        const r = await ctx.request.get(
          '/api/newsletter/unsubscribe?token=' + tokens[name],
          { maxRedirects: 0 },
        );
        assert.equal(r.status(), 307);
        assert.ok(
          r.headers().location.endsWith('/newsletter/unsubscribe-success'),
        );
      };
      await unsubscribe('leave');
      await a.getByLabel(/I reviewed/).check();
      await click('Approve version');
      const result = await (await click('Send next batch')).json();
      assert.deepEqual(
        [
          result.data.success,
          result.data.pending,
          result.data.failed,
          result.data.excluded,
        ],
        [1, 1, 1, 1],
      );
      assert.equal((await post(send)).status(), 200);
      assert.equal(calls.length, 3);
      assert.equal(inbox.size, 2);
      await ctx.addCookies([{ name: 'locale', value: 'zh-CN', url: base }]);
      await a.setViewportSize({ width: 390, height: 844 });
      await a.reload();
      await a.getByLabel('审核与投递记录').selectOption(campaign);
      await click('核对投递');
      await a.getByText(/en-US · 2 · .*SENT: 2/).waitFor();
      const retry = await click('重试失败件');
      assert.equal((await retry.json()).data.success, 3);
      assert.equal((await post(retry.request().postDataJSON())).status(), 200);
      assert.equal(calls.length, 4);
      assert.equal(inbox.size, 3);
      const records = await db.campaignDelivery.findMany({
        where: { campaignId: campaign },
      });
      assert.equal(records.filter(d => d.state === 'SENT').length, 3);
      assert.equal(records.filter(d => d.attempts === 2).length, 1);
      for (const mail of inbox.values()) {
        const name = mail.to.split('@')[0];
        assert.notEqual(name, 'leave');
        const lang = name === 'retry' ? 'zh-CN' : 'en-US';
        assert.ok(
          mail.subject.includes(lang === 'zh-CN' ? '冬季优惠' : 'Winter offer'),
        );
        assert.ok(mail.html.includes('USD') && mail.html.includes('WINTER'));
        assert.ok(
          mail.html.includes(base + '/' + lang + '/deals#offer-WINTER'),
        );
        assert.ok(
          mail.text.includes(
            '/api/newsletter/unsubscribe?token=' + tokens[name],
          ),
        );
      }
      const events = await db.adminAudit.findMany();
      assert.doesNotMatch(JSON.stringify(events), /@example|token=/);
      const logs = '/api/admin/email/logs?campaigns=1';
      const history = await (await ctx.request.get(logs)).text();
      assert.doesNotMatch(
        history,
        /@example.invalid.*buyer|buyer@example|retry@example|leave@example|late@example/,
      );
      for (const value of Object.values(tokens))
        assert.ok(!history.includes(value));
      const peer = await ctx
        .browser()
        .newContext({ baseURL: base, locale: 'en-US' });
      await peer.route('**/*', localOnly);
      await login(await peer.newPage(), peer);
      assert.equal((await peer.request.get(logs)).status(), 403);
      assert.equal(
        (await peer.request.post(url, { data: send })).status(),
        403,
      );
      const pref = '/api/shopping-preferences';
      const { owner, previous, markets } = await (
        await ctx.request.get(pref)
      ).json();
      const data = {
        owner,
        previous,
        revision: markets[0].revision,
        country: 'US',
        currency: 'USD',
        locale: 'zh-CN',
      };
      assert.ok((await ctx.request.put(pref, { data })).ok());
      await a.goto('/en-US/deals#offer-WINTER');
      await a.getByRole('heading', { name: 'Winter offer' }).waitFor();
      assert.equal(await a.locator('html').getAttribute('lang'), 'en-US');
      await unsubscribe('retry');
      assert.equal((await post(send)).status(), 200);
      assert.equal(calls.length, 4);
      const repeat = randomUUID();
      assert.equal((await post({ ...draft, id: repeat })).status(), 200);
      assert.equal(
        (
          await post({
            action: 'approve',
            id: repeat,
            complianceAccepted: true,
          })
        ).status(),
        200,
      );
      const next = await db.campaignDelivery.findFirstOrThrow({
        where: { campaignId: repeat },
        orderBy: { id: 'asc' },
      });
      const duplicate = await (
        await post({ action: 'send', id: repeat, first: next.id })
      ).json();
      assert.equal(duplicate.data.excluded, 2);
      assert.equal(calls.length, 4);
      await require('./localized-mail.cjs')({
        db,
        a,
        ctx,
        coupon,
        post,
        url,
        calls,
        inbox,
        campaign,
      });
      const second = randomUUID();
      assert.equal((await post({ ...draft, id: second })).status(), 200);
      await db.coupon.update({ where: { id: coupon.id }, data: { value: 6 } });
      assert.equal(
        (
          await post({
            action: 'approve',
            id: second,
            complianceAccepted: true,
          })
        ).status(),
        409,
      );
      assert.equal(calls.length, 5);
      console.log(
        'Campaign email: bilingual review, stale and missing variables rejected, unsubscribe, duplicate, receipt after timeout, one retry, 3 delivered, 1 excluded, mobile and log access OK',
      );
    },
  );
}
run()
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    server.close();
    await db.$disconnect();
  });
