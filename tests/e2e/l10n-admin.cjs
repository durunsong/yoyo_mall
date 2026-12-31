const assert = require('node:assert/strict');
const { sample } = require('./l10n-copy.cjs');
const press = (root, name) =>
  root.getByRole('button', { name, exact: true }).first().press('Enter');
async function write(a, path, action, method = 'POST') {
  const [res] = await Promise.all([
    a.waitForResponse(
      r =>
        new URL(r.url()).pathname === path && r.request().method() === method,
    ),
    action(),
  ]);
  if (!res.ok()) throw new Error(`${path}: ${res.status()}`);
  if (method !== 'PUT') return res.json();
}
async function language(a, code, repair = false) {
  const fr = code === 'fr-FR';
  const open = async () => {
    await a.goto('/admin/settings');
    await a.getByRole('heading', { name: '国际化管理' }).waitFor();
  };
  const save = () =>
    write(a, '/api/admin/settings', () => press(a, '保存设置'), 'PUT');
  await open();
  if (!repair) {
    await a.getByLabel('新语言代码').fill(code);
    await press(a, '添加草稿');
    await a.getByLabel(code + ' 显示名称').fill(fr ? 'Français' : '日本語');
    await a.getByLabel(code + ' 来源语').selectOption('zh-CN');
    await a.getByLabel(code + ' 回退语').selectOption('en-US');
    if (!fr) await a.getByLabel(code + ' 自动翻译').check();
    await save();
    await open();
  }
  await press(a, '管理语言包 ' + code);
  const pack = sample(code);
  if (repair) pack.navigation.language = 'Langue';
  const path = '/api/admin/settings/language-packs';
  const draft = await write(a, path, () =>
    a
      .getByLabel('导入语言包 ' + code)
      .setInputFiles({
        name: 'sample.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(pack)),
      }),
  );
  assert.deepEqual(
    draft.report.missing,
    fr && !repair ? ['navigation.language'] : [],
  );
  const live = await write(a, path, () => press(a, '发布所选版本 ' + code));
  await a.getByText(`当前版本：${live.live}`, { exact: true }).waitFor();
  if (!repair) {
    await a.getByLabel(code + ' 发布状态').selectOption('published');
    await save();
  }
  console.log(
    code,
    'published pack',
    live.live,
    'missing',
    draft.report.missing,
  );
  return pack;
}
async function candidates(a, panel, code, lookup) {
  const rows = panel
    .locator('section[aria-label="逐字段候选"] > div')
    .filter({ has: a.locator(`textarea[aria-label^="候选 · ${code} ·"]`) });
  await rows.first().waitFor();
  const changes = [];
  for (const row of await rows.all()) {
    const text = (await row.locator('p').first().innerText()).replace(
      /^原文：/,
      '',
    );
    const name = await row.locator('strong').innerText();
    const next = lookup(text, name);
    if (!next) continue;
    await row.locator('textarea').fill(next);
    const refreshed = a.waitForResponse(
      r =>
        r.url().includes('/api/admin/translations?') &&
        r.request().method() === 'GET' &&
        r.url().includes(code),
    );
    await write(a, '/api/admin/translations', () =>
      row.getByRole('button').press('Enter'),
    );
    await refreshed;
    await row.locator('strong').filter({ hasText: '已保护' }).waitFor();
    changes.push(next);
  }
  assert(changes.length, code);
  return changes;
}
async function product(a, codes, words) {
  const form = a.getByRole('dialog');
  for (const category of [true, false]) {
    await a.goto('/admin/products');
    if (category) {
      await a.getByPlaceholder('搜索分类...').fill('夏季短袖');
      await press(a, '编辑分类');
    } else await press(a, '编辑商品 棉质短袖');
    await press(form, '编辑译文');
    for (const code of codes) {
      await form.getByLabel('译文语言').selectOption(code);
      await candidates(a, form, code, text => words[code][text]);
    }
  }
  const path = '/api/admin/translations/product-release';
  const report = await write(
    a,
    path,
    () => press(form, '预览已保存版本'),
    'GET',
  );
  for (const code of codes) {
    const group = report.groups.find(g => g.locale === code);
    assert(group?.ready, JSON.stringify(group));
    await form.getByRole('checkbox', { name: code + ' · 就绪' }).check();
  }
  await write(a, path, () =>
    press(form, '确认保存并发布 · zh-CN + ' + codes.length),
  );
  await form.waitFor({ state: 'hidden' });
  console.log('Reviewed product and category', codes);
}
async function review(a, panel, count) {
  await panel.locator('summary').filter({ hasText: '预览与审核' }).click();
  for (const action of ['通过所选', '发布所选']) {
    const boxes = panel.locator('[data-review] input[type=checkbox]:enabled');
    await boxes.first().waitFor();
    assert.equal(await boxes.count(), count);
    for (const box of await boxes.all()) await box.check();
    const refreshed = a.waitForResponse(
      r =>
        r.url().includes('/api/admin/translations?') &&
        r.request().method() === 'GET',
    );
    const data = await write(a, '/api/admin/translations/review', () =>
      press(panel, action),
    );
    assert(
      data.results.every(r => !r.error),
      JSON.stringify(data),
    );
    await refreshed;
    if (action === '通过所选')
      await panel
        .getByText(/候选 · approved/)
        .first()
        .waitFor();
  }
}
async function discover(a, code, shirt, words) {
  await a.goto('/admin/settings');
  const panel = a.locator('#search-prompts');
  if (code === 'ja-JP') {
    await panel.getByLabel('中文搜索提示').fill('找夏装');
    await panel.getByLabel('英文搜索提示').fill('Find shirts');
    for (const [kind, target, zh, en] of [
      ['product', shirt.id, '夏季热卖', 'Summer hit'],
      ['category', shirt.categoryId, '夏装', 'Summer'],
      ['keyword', shirt.sku, '本周推荐', 'Pick'],
    ]) {
      await press(panel, '添加热搜');
      const g = panel.getByRole('group', { name: /热搜项/ }).last();
      await g.getByLabel('目标类型').selectOption(kind);
      if (kind === 'keyword') await g.getByLabel('查询词').fill(target);
      else await g.getByLabel('选择目标').selectOption(target);
      await g.getByLabel('中文名称').fill(zh);
      await g.getByLabel('英文名称').fill(en);
      if (kind === 'product') await g.getByLabel('中文别名').fill('棉衫');
    }
    await press(panel, '保存搜索配置');
    await panel.getByText('搜索配置已保存').waitFor();
  }
  await panel.getByLabel('搜索译文语言').selectOption(code);
  const changed = await candidates(a, panel, code, text => words[text]);
  assert.equal(changed.length, 5);
  await review(a, panel, 5);
  console.log(code, 'published prompt, category, keyword and product alias');
}
async function notice(a, code, words) {
  await Promise.all([
    a.waitForResponse(
      r => r.url().includes('/api/admin/translations?locale=') && r.ok(),
    ),
    a.goto('/admin/translations'),
  ]);
  const panel = a.locator('[data-merch="订单通知"]:visible');
  await panel.locator('summary').first().press('Enter');
  await panel.getByLabel('订单通知译文语言').selectOption(code);
  const changed = await candidates(a, panel, code, (text, name) => {
    const event = Object.keys(words).find(key => name.startsWith(key + ' · '));
    if (!event) return;
    return name.includes(' · title')
      ? words[event]
      : text.replace('订单', code === 'fr-FR' ? 'Commande' : '注文');
  });
  await review(a, panel, changed.length);
  console.log(code, 'notice fields', changed.length);
}
async function policy(a, code) {
  await a.goto('/admin/footer-config');
  const form = a.getByRole('region', { name: '服务内容审批' });
  await form.getByLabel('内容语言').selectOption(code);
  await form.getByText(/^核准原文/).waitFor();
  for (const slug of ['shipping', 'returns', 'privacy', 'terms']) {
    const select = form.getByLabel('服务页面', { exact: true });
    await select.selectOption(slug);
    await form
      .getByLabel(require('../../src/lib/navigation/support').topics[slug][0], {
        exact: true,
      })
      .waitFor();
    const source = form.getByText(/^核准原文/);
    await source.waitFor();
    const original = await source
      .locator('..')
      .locator('p.whitespace-pre-line')
      .allTextContents();
    const fields = form.locator('textarea');
    await fields.first().waitFor();
    for (const [i, field] of (await fields.all()).entries())
      await field.fill(
        `${code === 'fr-FR' ? 'Conditions' : 'ご案内'} ${slug} ${original[i]}`,
      );
    await Promise.all([
      a.waitForResponse(
        r => r.url().includes('/api/admin/service-releases?') && r.ok(),
      ),
      write(
        a,
        '/api/admin/service-releases',
        () => press(form, '保存待审稿'),
        'PUT',
      ),
    ]);
    await form.getByLabel('审批来源').fill('journey-fixture');
    await Promise.all([
      a.waitForResponse(
        r => r.url().includes('/api/admin/service-releases?') && r.ok(),
      ),
      write(
        a,
        '/api/admin/service-releases',
        () => press(form, '核准并发布'),
        'PUT',
      ),
    ]);
    await form.getByText(/线上版本：v1/).waitFor();
  }
  console.log(code, 'four policies approved');
}
module.exports = { language, product, discover, notice, policy, press, write };
