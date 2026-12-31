const assert = require('node:assert/strict');
const fs = require('node:fs');
module.exports = async (db, a) => {
  const api = a.request,
    ja = 'ja-JP',
    en = 'en-US',
    zh = 'zh-CN';
  const content = Object.fromEntries(
    fs
      .readdirSync('public/locales/en-US')
      .filter(f => f.endsWith('.json') && f !== 'admin.json')
      .map(f => [
        f.slice(0, -5),
        JSON.parse(fs.readFileSync('public/locales/en-US/' + f, 'utf8')),
      ]),
  );
  const pack = await db.languagePack.create({ data: { locale: ja, content } });
  await db.languagePackHead.upsert({
    where: { locale: ja },
    create: { locale: ja, packId: pack.id },
    update: { packId: pack.id },
  });
  const languageDirectory = [
    { code: zh, state: 'published' },
    { code: en, state: 'published' },
    {
      code: ja,
      source: en,
      fallback: en,
      state: 'published',
      displayName: '日本語',
    },
  ];
  const settings = { defaultLanguage: en, languageDirectory };
  await db.systemSettings.upsert({
    where: { id: 'global' },
    create: { id: 'global', ...settings },
    update: settings,
  });
  const root = '/api/admin/translations',
    query = root + '?kind=notice&scope=preparation&id=global&locale=' + ja;
  async function req(url, data, status = 200) {
    const r = data ? await api.post(url, { data }) : await api.get(url);
    assert.equal(r.status(), status, await r.text());
    return r.json();
  }
  const rows = async () =>
    (await req(query)).rows.filter(r => r.resource === 'notice:shipped');
  const ref = ({ key, revision }) => ({ key, revision });
  const all = (await req(query)).rows;
  assert.equal(all.length, 20);
  assert(all.every(r => !/@|Frozen Road|TRACK-/.test(r.original)));
  for (const r of await rows()) {
    if (r.field === 'message')
      await req(query, { action: 'draft', ...ref(r), text: '発送済み' }, 400);
    await req(query, {
      action: 'draft',
      ...ref(r),
      text:
        r.field === 'title'
          ? '発送しました'
          : r.original.replace('Order', '注文'),
    });
  }
  await Promise.all([
    a.waitForResponse(
      r => r.url().includes('/api/admin/translations?locale=') && r.ok(),
    ),
    a.goto('/admin/translations'),
  ]);
  const panel = a.locator('[data-merch="订单通知"]:visible');
  await panel.locator('summary').first().press('Enter');
  await panel.getByLabel('订单通知译文语言').selectOption(ja);
  await panel.getByText('预览已保存的候选 · 不代表已发布').press('Enter');
  await panel.getByText('発送しました', { exact: true }).first().waitFor();
  for (const width of [320, 1024, 1920]) {
    await a.setViewportSize({ width, height: 844 });
    await panel.evaluate(async n => {
      await Promise.all(
        n
          .closest('main')
          .parentElement.getAnimations()
          .map(a => a.finished),
      );
    });
    assert(
      await panel.evaluate(n => n.scrollWidth <= n.clientWidth + 1),
      String(width),
    );
  }
  for (const [action, limit, error] of [
    ['publish', 2, 'REVIEW'],
    ['approve', 2],
    ['publish', 1, 'REQUIRED'],
    ['publish', 2],
  ]) {
    const { results } = await req(root + '/review', {
      action,
      locale: ja,
      fields: (await rows()).slice(0, limit).map(ref),
    });
    assert(
      results.every(r => r.error === error),
      JSON.stringify(results),
    );
  }
  const preference = () =>
    api.patch('/api/user/profile', { data: { notificationLocale: ja } });
  assert.equal((await preference()).status(), 200);
  return async order => {
    const where = { link: '/account/orders/' + order.id };
    const message = await db.userNotification.findFirstOrThrow({ where });
    assert.equal(message.messageLocale, ja);
    assert.equal(message.title, '発送しました');
    assert.equal(
      message.message,
      `注文 #${order.orderNumber} · 発送しました · UPS · TRACK-${order.orderNumber}`,
    );
    await db.systemSettings.update({
      where: { id: 'global' },
      data: {
        languageDirectory: languageDirectory.map(l =>
          l.code === ja ? { ...l, state: 'disabled' } : l,
        ),
      },
    });
    assert.equal((await preference()).status(), 400);
    return async () => {
      const records = await db.userNotification.findMany({ where });
      assert.equal(records.filter(r => r.messageLocale === en).length, 3);
      assert.equal(
        records.find(r => r.id === message.id).message,
        message.message,
      );
      assert.equal(await db.translationTask.count(), 0);
      await a
        .getByRole('button', { name: message.title, exact: true })
        .waitFor();
      console.log(
        'E5: twenty template fields, missing tokens/half releases blocked, preference overrides transaction; disabled fallback, shipped snapshot and replay OK',
      );
    };
  };
};
