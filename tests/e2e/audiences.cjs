const assert = require('node:assert/strict');
const { createPrisma } = require('../../prisma/client.cjs');
const { randomUUID } = require('node:crypto');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_audiences_test');
assert.equal(process.env.YOYO_AUDIENCES_TEST, '1');
const db = createPrisma(),
  base = 'http://127.0.0.1:35027';
require('./admin-session.cjs')(
  db,
  base,
  async ({ ctx, a, localOnly, login }) => {
    const api = '/api/admin/audiences',
      list = '/api/admin/newsletter/subscribers',
      exportPath = '/api/admin/newsletter/export',
      recipients = '/api/admin/email/recipients';
    await db.marketConfig.create({
      data: {
        countryCode: 'US',
        countryName: 'United States',
        currency: 'USD',
      },
    });
    const traits = { tags: ['West'], country: 'US', locale: 'en-US' };
    const address = id => id + '@example.invalid';
    for (const id of [
      'buyer',
      'BUYER',
      'member',
      'pending',
      'bounced',
      'former',
      'second',
    ])
      await db.user.create({
        data: {
          email: address(id),
          ...(id === 'buyer' ? {} : { marketing: { create: traits } }),
        },
      });
    const active = { status: 'ACTIVE', confirmedAt: new Date() };
    const cancelled = randomUUID();
    await db.newsletterSubscriber.createMany({
      data: [
        ...['buyer', 'BUYER', 'second', 'subscriber'].map(id => ({
          ...active,
          email: address(id),
          unsubscribeToken: id === 'buyer' ? cancelled : randomUUID(),
        })),
        { email: address('pending'), status: 'PENDING' },
        { email: address('bounced'), status: 'BOUNCED' },
        {
          email: address('former'),
          status: 'UNSUBSCRIBED',
          unsubscribedAt: new Date(),
        },
      ],
    });
    const before = await db.newsletterSubscriber.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, status: true, updatedAt: true },
    });
    const buyer = await db.user.findUnique({
      where: { email: address('buyer') },
    });
    await ctx.addCookies([{ name: 'locale', value: 'en-US', url: base }]);
    await a.goto('/admin/users?id=' + buyer.id);
    await require('./list-filters.cjs')(a, /搜索用户/);
    await a.getByRole('button', { name: 'Audience tags' }).press('Enter');
    const dialog = a.getByRole('dialog');
    await dialog.locator('[name=tag]').fill('West, West');
    await dialog.locator('[name=country]').selectOption('US');
    await dialog.locator('[name=locale]').selectOption('en-US');
    await dialog.getByRole('button', { name: 'Save tags' }).press('Enter');
    await dialog.getByText('Saved', { exact: true }).waitFor();
    assert.deepEqual(
      (await db.marketingProfile.findUnique({ where: { userId: buyer.id } }))
        .tags,
      ['West'],
    );
    assert.deepEqual(
      await db.newsletterSubscriber.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, status: true, updatedAt: true },
      }),
      before,
    );
    const post = async data => ctx.request.post(api, { data });
    assert.equal(
      (
        await post({ action: 'profile', userId: buyer.id, revision: 0, traits })
      ).status(),
      409,
    );
    assert.equal((await post({ action: 'preview', filter: {} })).status(), 400);
    const empty = await (
      await post({ action: 'preview', filter: { tag: 'Nobody' } })
    ).json();
    assert.deepEqual(empty, { members: 0, total: 0, emails: [] });
    await a.goto('/admin/newsletter');
    await require('./list-filters.cjs')(a, /搜索邮箱/);
    const panel = a
      .getByRole('heading', { name: 'Customer groups and consent' })
      .locator('..');
    await panel.locator('[name=name]').fill('West coast');
    await panel.locator('[name=tag]').fill('West');
    await panel.locator('[name=country]').selectOption('US');
    await panel.locator('[name=locale]').selectOption('en-US');
    await panel.getByRole('button', { name: 'Save group' }).press('Enter');
    await panel.getByText('Saved', { exact: true }).waitFor();
    await panel.getByRole('button', { name: 'Preview audience' }).click();
    await panel.getByText('Members: 7 · Reachable: 2').waitFor();
    const group = await db.audienceGroup.findFirstOrThrow();
    assert.deepEqual(group.filter, {
      tag: 'West',
      country: 'US',
      locale: 'en-US',
    });
    const raw = await (await ctx.request.get(list)).text();
    assert.doesNotMatch(raw, /verifyToken|unsubscribeToken|metadata/);
    const csv = await (await ctx.request.get(exportPath)).text();
    assert.equal(csv.match(/buyer@example.invalid/gi).length, 1);
    assert.match(csv, /subscriber@example.invalid/);
    assert.doesNotMatch(csv, /pending|member|former|bounced/);
    const filtered = async () =>
      (
        await (
          await ctx.request.get(recipients + '?tag=West&country=US&limit=1')
        ).json()
      ).data;
    assert.equal((await filtered()).pagination.total, 2);
    // Change authoritative data without triggering even a confirmation email.
    await db.newsletterSubscriber.update({
      where: { email: address('buyer') },
      data: { status: 'UNSUBSCRIBED', unsubscribedAt: new Date() },
    });
    await ctx.addCookies([{ name: 'locale', value: 'zh-CN', url: base }]);
    await a.setViewportSize({ width: 390, height: 844 });
    await a.reload();
    const cn = a
      .getByRole('heading', { name: '客户分组与订阅受众' })
      .locator('..');
    await cn.getByLabel('已保存分组').selectOption(group.id);
    const preview = async count => {
      const pending = a.waitForResponse(
        r => r.url() === base + api && r.request().method() === 'POST',
      );
      await cn.getByRole('button', { name: '预览受众' }).press('Enter');
      assert.equal((await (await pending).json()).total, count);
      await cn.getByText('匹配会员: 7 · 可触达: ' + count).waitFor();
    };
    await preview(1);
    assert.equal((await filtered()).recipients[0].email, address('second'));
    await db.newsletterSubscriber.update({
      where: { email: address('second') },
      data: { confirmedAt: null },
    });
    await preview(0);
    await db.newsletterSubscriber.update({
      where: { email: address('second') },
      data: { confirmedAt: new Date(), status: 'BOUNCED' },
    });
    await preview(0);
    const guest = await ctx
      .browser()
      .newContext({ baseURL: base, locale: 'en-US' });
    await guest.route('**/*', localOnly);
    const page = await guest.newPage();
    await login(page, guest);
    for (const path of [list, exportPath, recipients, api])
      assert.equal((await guest.request.get(path)).status(), 403);
    assert.equal(
      (
        await guest.request.post(api, {
          data: { action: 'preview', filter: group.filter },
        })
      ).status(),
      403,
    );
    const audit = await db.adminAudit.findMany();
    assert.ok(
      audit.some(
        row => row.action === 'audience-preview' && row.version === '7/2',
      ),
    );
    assert.ok(
      audit.some(
        row => row.action === 'newsletter-export' && row.version === '3',
      ),
    );
    assert.doesNotMatch(JSON.stringify(audit), /@example|West|buyer/i);
    assert.equal(await db.adminEmailLog.count(), 0);
    console.log(
      'Audience: explicit profile, saved group, 7 members / 2 addresses → 1 → 0; stale and empty rejected, mobile keyboard, no delivery, no raw addresses or tokens',
    );
  },
)
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
