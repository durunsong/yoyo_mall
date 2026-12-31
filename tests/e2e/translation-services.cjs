const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
module.exports = async ({
  db,
  base,
  ctx,
  login,
  localOnly,
  post,
  serviceCalls,
}) => {
  const endpoint = '/api/admin/translations/services?locale=en-US';
  const admin = await ctx
    .browser()
    .newContext({ baseURL: base, locale: 'en-US' });
  admin.setDefaultTimeout(9000);
  await admin.route('**/*', localOnly);
  const previous = (
    await db.systemSettings.findUniqueOrThrow({ where: { id: 'global' } })
  ).languageDirectory;
  const languageDirectory = [
    { code: 'zh-CN', state: 'published' },
    { code: 'en-US', state: 'published', source: 'zh-CN' },
  ];
  await db.systemSettings.update({
    where: { id: 'global' },
    data: { languageDirectory },
  });
  try {
    const cmd = {
      action: 'save',
      mode: 'balanced',
      scope: 'catalog',
      revision: 0,
    };
    assert.equal((await admin.request.get(endpoint)).status(), 401);
    assert.equal(
      (await ctx.request.post(endpoint, { data: cmd })).status(),
      403,
    );
    const a = await admin.newPage();
    await login(a, admin, 'SUPER_ADMIN');
    const access = await (await admin.request.get(endpoint)).json();
    assert(access.canManage);
    assert(access.isolated);
    assert.doesNotMatch(
      JSON.stringify(access),
      /http|key|secret|token|bearer/i,
    );
    assert.equal(
      (
        await admin.request.post(endpoint, {
          data: { ...cmd, key: 'not-accepted' },
        })
      ).status(),
      400,
    );
    const sku = 'CASE-' + randomUUID().replace(/\d/g, 'X');
    const item = await db.product.create({
      data: {
        name: 'Acme 模型 XR12',
        sku,
        brand: 'Acme',
        price: 21,
        status: 'PUBLISHED',
        slug: sku,
        category: { create: { name: '合成样本', slug: sku } },
        description: `<b>${sku} {{count}} 2.5 书架</b>`,
      },
    });
    const read = async field =>
      (
        await (
          await ctx.request.get('/api/admin/translations?locale=en-US')
        ).json()
      ).rows.find(
        r => r.resource === 'product:' + item.id && r.field === field,
      );
    async function run(field) {
      const row = await read(field),
        batch = randomUUID();
      await post({
        action: 'start',
        locale: 'en-US',
        batch,
        fields: [{ key: row.key, revision: row.revision }],
      });
      const command = { action: 'run', batch, key: row.key, attempts: 0 };
      const [result] = await post(command);
      return { result, command };
    }
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto('/admin/translations');
    const area = a.getByRole('main');
    await area
      .getByText(/Filtered|筛选结果|matching/i)
      .first()
      .waitFor();
    await area
      .locator('summary')
      .filter({ hasText: /Translation services|翻译设置/ })
      .press('Enter');
    const button = name => area.getByRole('button', { name });
    const change = async mode => {
      await area.getByLabel(/Translation strategy|翻译策略/).selectOption(mode);
      const wait = a.waitForResponse(
        r => r.url() === base + endpoint && r.request().method() === 'POST',
      );
      await button(/Save strategy|保存策略/).press('Enter');
      assert.equal((await wait).status(), 200);
    };
    await change('manual');
    assert.equal((await run('name')).result.error, 'DISABLED');
    assert.equal(serviceCalls.length, 0);
    await change('balanced');
    assert.equal(
      (await admin.request.post(endpoint, { data: cmd })).status(),
      409,
    );
    const trial = async provider => {
      await button(/Translate synthetic sample|试译合成样本/).press('Enter');
      await area.getByText(new RegExp(provider + ' · 12')).waitFor();
      assert.equal(serviceCalls.at(-1).path, '/' + provider);
    };
    await trial('fast');
    await area.getByLabel(/Service module|服务模块/).selectOption('marketing');
    await change('refine');
    await trial('refine');
    assert(
      await a.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    for (const [field, provider] of [
      ['name', 'fast'],
      ['description', 'refine'],
    ]) {
      const { result } = await run(field);
      assert.equal(result.provider, provider);
      assert.equal(result.usageUnits, 12);
      assert.equal(result.receipt, 'accepted');
      const row = await read(field);
      assert.equal(row.candidate, 'Translated ' + item[field]);
      assert(!row.published);
      assert.equal(row.review, 'pending');
    }
    assert.equal(serviceCalls.length, 4);
    for (const { path, input } of serviceCalls) {
      assert.equal(
        input.operation,
        path === '/fast' ? 'translate' : 'transcreate',
      );
      assert.equal(input.source, 'zh-CN');
      assert.equal(input.target, 'en-US');
      assert.deepEqual(Object.keys(input.rows[0]).sort(), ['id', 'text']);
      assert.doesNotMatch(
        JSON.stringify(input),
        /XR12|IKEA|2\.5|Acme|\{\{count|<b>|@|Bearer/,
      );
      assert(!JSON.stringify(input).includes(sku));
    }
    for (const [text, error] of [
      ['customer@example.invalid', 'INPUT'],
      ['错语', 'FORMAT'],
      ['缺行', 'FORMAT'],
      ['损坏 {{count}}', 'FORMAT'],
      ['限流', 'RATE_LIMIT'],
      ['超时', 'UNKNOWN'],
    ]) {
      await db.product.update({
        where: { id: item.id },
        data: { metaTitle: text },
      });
      const before = serviceCalls.length;
      const { result, command } = await run('metaTitle');
      assert.equal(result.error, error);
      assert.equal(serviceCalls.length, before + (error === 'INPUT' ? 0 : 1));
      assert.equal((await read('metaTitle')).candidate, '');
      assert(!JSON.stringify(result).includes(text));
      if (error === 'UNKNOWN') {
        assert.equal(result.receipt, 'unknown');
        await post({ ...command, attempts: 1 });
        const uncertain = await read('metaTitle');
        await post(
          {
            action: 'start',
            batch: randomUUID(),
            locale: 'en-US',
            fields: [{ key: uncertain.key, revision: uncertain.revision }],
          },
          409,
        );
        assert.equal(serviceCalls.length, before + 1);
      }
    }
    console.log(
      'C1 isolated only: synthetic trial, manual, super-admin, fast/refine, masked calls, usage, 429, no PII, wrong language, missing row, corrupt structure and unknown receipt OK',
    );
  } finally {
    await admin.close();
    await db.systemSettings.update({
      where: { id: 'global' },
      data: {
        languageDirectory: previous ?? require('@prisma/client').Prisma.DbNull,
      },
    });
  }
};
