const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
module.exports = async ({
  db,
  a,
  ctx,
  coupon,
  post,
  url,
  calls,
  inbox,
  campaign,
}) => {
  const before = await db.newsletterCampaign.findUniqueOrThrow({
    where: { id: campaign },
  });
  const { req, publish } = await require('./localized-offer.cjs')(
    db,
    a,
    coupon,
  );
  await publish('promotion');
  const locale = 'ja-JP';
  for (const name of ['accept', 'cancel', 'unknown']) {
    const email = name + '@example.invalid';
    await db.user.create({
      data: {
        email,
        marketing: { create: { country: 'US', locale, tags: ['Japan'] } },
      },
    });
    if (name !== 'unknown')
      await db.newsletterSubscriber.create({
        data: {
          email,
          status: 'ACTIVE',
          confirmedAt: new Date(),
          unsubscribeToken: randomUUID(),
        },
      });
  }
  await a.goto('/admin/newsletter');
  await a.locator('[name=locale]').first().selectOption(locale);
  const group = await db.audienceGroup.create({
    data: { name: 'Island', filter: { tag: 'Japan', locale, country: 'US' } },
  });
  await a.goto('/admin/email');
  await a.locator('[name=offer]').selectOption(coupon.id);
  await a.getByText('扩展语言 · 邮件翻译原文').press('Enter');
  const saving = a.waitForResponse(
    r => r.url().endsWith(url) && r.request().method() === 'PUT',
  );
  await a.getByRole('button', { name: '保存翻译原文' }).press('Enter');
  assert.equal((await saving).status(), 200);
  const history =
    '/api/admin/translations/backfill?kind=marketing&locale=' + locale;
  await req(history, { action: 'estimate', revision: 0 });
  const stats = await req(history, { action: 'step' });
  assert.equal(stats.totals.total, 5);
  await publish('mail');
  assert.equal(calls.length, 4);
  async function prepare() {
    const { published } = await req(url + '?couponId=' + coupon.id);
    assert(published[locale]);
    const input = {
      groupId: group.id,
      couponId: coupon.id,
      templates: published,
    };
    const id = randomUUID();
    const result = await req(url, { action: 'preview', id, input });
    assert.equal(result.data.count, 2);
    const preview = result.data.previews[0];
    assert.match(preview.subject, /冬の特典/);
    assert.match(preview.html, /5 USD/);
    assert.match(preview.html, /PREVIEW/);
    const first = (
      await db.campaignDelivery.findFirstOrThrow({
        where: { campaignId: id },
        orderBy: { id: 'asc' },
      })
    ).id;
    const send = { action: 'send', id, first };
    await req(url, send, 409);
    await req(url, { action: 'approve', id, complianceAccepted: true });
    return { input, id, send };
  }
  const prior = await prepare();
  prior.input.templates[locale].body = '{{title}}';
  await req(
    url,
    { action: 'preview', id: randomUUID(), input: prior.input },
    409,
  );
  await publish('mail', { subject: '特別なご案内：{{title}}' });
  await req(url, prior.send, 409);
  assert.equal(calls.length, 4);
  const final = await prepare();
  await db.newsletterSubscriber.updateMany({
    where: { email: 'cancel@example.invalid' },
    data: { unsubscribedAt: new Date() },
  });
  const r = await req(url, final.send);
  assert.equal(r.data.success, 1);
  assert.equal(r.data.excluded, 1);
  await req(url, final.send);
  assert.equal(calls.length, 5);
  assert.equal(calls.at(-1), 'accept@example.invalid');
  const msg = [...inbox.values()].at(-1);
  assert.match(msg.subject, /特別なご案内：Winter 冬の特典/);
  assert.match(msg.html, /ja-JP\/deals#offer-WINTER/);
  assert.doesNotMatch(msg.html, /PREVIEW|\{\{/);
  const savedSource = (await req(url + '?couponId=' + coupon.id)).source;
  const update = async data => ctx.request.put(url, { data });
  assert.equal((await update({ ...savedSource, body: 'bad' })).status(), 409);
  assert.equal(
    (await update({ ...savedSource, subject: 'Changed {{title}}' })).status(),
    200,
  );
  assert.equal((await update(savedSource)).status(), 409);
  assert.deepEqual((await req(url + '?couponId=' + coupon.id)).published, {});
  await req(
    url,
    { action: 'preview', id: randomUUID(), input: final.input },
    409,
  );
  assert.equal(calls.length, 5);
  assert.deepEqual(
    await db.newsletterCampaign.findUniqueOrThrow({ where: { id: campaign } }),
    before,
  );
  console.log(
    'E4: five fields, stale reviewed version blocked, malformed variables, unconfirmed and opted out excluded; one delivery, history unchanged OK',
  );
};
