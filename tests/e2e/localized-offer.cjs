const assert = require('node:assert/strict');
const fs = require('node:fs');
module.exports = async (db, a, coupon) => {
  const api = a.request,
    base = new URL(a.url()).origin,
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
  await db.marketConfig.update({
    where: { id: coupon.marketId },
    data: { languages: [en, zh, ja] },
  });
  const root = '/api/admin/translations',
    query =
      root +
      '?kind=marketing&scope=preparation&id=' +
      coupon.id +
      '&locale=' +
      ja;
  async function req(url, data, status = 200) {
    const r = data ? await api.post(url, { data }) : await api.get(url);
    assert.equal(r.status(), status, await r.text());
    return r.json();
  }
  const rows = async kind =>
    (await req(query)).rows.filter(r => r.resource === kind + ':' + coupon.id);
  const ref = ({ key, revision }) => ({ key, revision });
  async function publish(kind, override = {}) {
    const texts = {
      title: coupon.code === 'WINTER' ? 'Winter 冬の特典' : '冬の特典',
      description: '対象商品限定',
      tag: '期間限定',
      subject: '冬のご案内：{{title}}',
      body: '<p>適用 {{code}} · {{amount}} {{currency}} · {{date}}</p>{{unsubscribe}}',
      ...override,
    };
    const before = await rows(kind);
    assert.equal(before.length, kind === 'mail' ? 2 : 3);
    for (const row of before) {
      if (row.field === 'body')
        await req(
          query,
          {
            action: 'draft',
            ...ref(row),
            text: texts.body.replace('{{date}}', ''),
          },
          400,
        );
      await req(query, {
        action: 'draft',
        ...ref(row),
        text: texts[row.field],
      });
    }
    if (kind === 'promotion') {
      await a.goto('/admin/promotions');
      await a.getByLabel('选择活动').selectOption(coupon.code);
    } else {
      await a.goto('/admin/email');
      const loaded = a.waitForResponse(r =>
        r.url().includes('email/send?couponId='),
      );
      await a.locator('[name=offer]').selectOption(coupon.id);
      await loaded;
      await a.getByText('扩展语言 · 邮件翻译原文').press('Enter');
      await a.getByLabel('模板主题').waitFor();
    }
    const name = kind === 'promotion' ? '活动' : '邮件';
    const panel = a.locator(`[data-merch="${name}"]`);
    await panel.locator('summary').first().press('Enter');
    await panel.getByLabel(name + '译文语言').selectOption(ja);
    await panel.getByText('预览已保存的候选 · 不代表已发布').press('Enter');
    await panel
      .getByText(kind === 'promotion' ? texts.title : texts.subject, {
        exact: true,
      })
      .first()
      .waitFor();
    for (const width of [320, 1024, 1920]) {
      await a.setViewportSize({ width, height: 844 });
      await a.waitForFunction(() => {
        const n = document.querySelector('main');
        return !n.parentElement.getAnimations().length && n.clientWidth > 240;
      });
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
    for (const action of ['publish', 'approve', 'publish'].entries()) {
      const results = (
        await req(root + '/review', {
          action: action[1],
          locale: ja,
          fields: (await rows(kind)).map(ref),
        })
      ).results;
      assert(
        results.every(r => (action[0] === 0 ? r.error === 'REVIEW' : !r.error)),
        JSON.stringify(results),
      );
    }
  }
  return { publish, req, rows };
};
