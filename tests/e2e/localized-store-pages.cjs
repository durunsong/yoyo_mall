const assert = require('node:assert/strict');
const fs = require('node:fs');
module.exports = async (db, a, page, manager) => {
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
      source: zh,
      fallback: zh,
      state: 'published',
      displayName: '日本語',
    },
  ];
  const settings = { defaultLanguage: zh, languageDirectory };
  await db.systemSettings.upsert({
    where: { id: 'global' },
    create: { id: 'global', ...settings },
    update: settings,
  });
  const endpoint = '/api/admin/service-releases',
    root = '/api/admin/translations',
    query = root + '?kind=service&scope=preparation&id=global&locale=' + ja;
  async function request(client, method, url, data, status = 200) {
    const r = await client[method](url, { data });
    assert.equal(r.status(), status, `${url} ${await r.text()}`);
    return r.json();
  }
  const get = url => request(api, 'get', url),
    post = (url, data, code) => request(api, 'post', url, data, code);
  const read = (slug, locale = ja) =>
    get(endpoint + '?slug=' + slug + '&locale=' + locale);
  const put = (data, code = 200, client = api) =>
    request(client, 'put', endpoint, data, code);
  const save = async (slug, locale, paragraphs, code) => {
    const { revision, binding } = await read(slug, locale);
    return put(
      { slug, locale, revision, binding, paragraphs, action: 'save' },
      code,
    );
  };
  const approve = (slug, locale, revision, code, client = manager.request) =>
    put(
      { slug, locale, revision, source: 'fixture-review', action: 'approve' },
      code,
      client,
    );
  const source = async (slug, paragraphs) =>
    approve(slug, zh, (await save(slug, zh, paragraphs)).revision);
  await source('returns', ['测试条件', '测试流程']);
  await source('help', ['<b>选购说明</b>\n查看尺码']);
  const section = await db.footerSection.findUniqueOrThrow({
    where: { key: 'legacy' },
    include: { links: true },
  });
  const hidden = await db.footerLink.create({
    data: {
      sectionId: section.id,
      name: 'Not enabled',
      href: '/cart',
      isActive: false,
    },
  });
  await request(api, 'put', '/api/admin/footer-links/' + hidden.id, {
    name: 'Invisible sample',
  });
  const item = await db.storePage.findFirstOrThrow({
    where: { locale: zh, slug: 'size-guide', scope: 'GB' },
  });
  const resource = 'page:' + item.id,
    policy = 'policy:store:returns';
  const rows = async () => (await get(query)).rows;
  const original = await rows();
  const history = root + '/backfill?kind=service&locale=' + ja;
  await post(history, { action: 'estimate', revision: 0 });
  const stats = await post(history, { action: 'step' });
  assert.equal(stats.totals.total, original.length);
  assert.equal(original.filter(r => r.resource === resource).length, 3);
  assert.doesNotMatch(
    JSON.stringify(original),
    /Invisible sample|example.invalid|测试区|Not our market|Broken target/,
  );
  const find = async (resource, field) => {
    const row = (await rows()).find(
      r => r.resource === resource && r.field === field,
    );
    assert(row, resource + field);
    return { key: row.key, revision: row.revision };
  };
  const draft = async ([r, f, text], code) =>
    post(query, { action: 'draft', ...(await find(r, f)), text }, code);
  const act = async (action, list) => {
    const fields = await Promise.all(list.map(([r, f]) => find(r, f)));
    return (await post(root + '/review', { action, locale: ja, fields }))
      .results;
  };
  const texts = [
    [resource, 'title', 'サイズ案内'],
    [resource, 'body', 'まず寸法を測ります'],
    [resource, 'alt', '採寸の図'],
    ['section:' + section.id, 'title', 'お買い物'],
    [
      'link:' + section.links.find(l => l.href === '/help').id,
      'name',
      'ご利用案内',
    ],
  ];
  const conditions = [
    [policy, '0', '返品条件'],
    [policy, '1', '返品手順'],
  ];
  await draft([policy, '0', '<u>勝手な条件</u>'], 400);
  for (const t of [...texts, ...conditions]) await draft(t);
  await a.goto('/admin/translations');
  await a.getByRole('main').first().waitFor();
  await a.goto('/admin/footer-config');
  const panel = a.locator('[data-merch="服务"]');
  await panel.locator('summary').first().press('Enter');
  await panel.getByLabel('服务译文语言').selectOption(ja);
  await panel.getByRole('textbox').first().waitFor();
  const preview = panel.getByText('预览已保存的候选 · 不代表已发布');
  await preview.press('Enter');
  await panel
    .getByText('まず寸法を測ります', { exact: true })
    .first()
    .waitFor();
  for (const width of [320, 1024, 1920]) {
    await a.setViewportSize({ width, height: 844 });
    await require('./admin-layout.cjs')(a);
    assert(
      await panel.evaluate(n => n.scrollWidth <= n.clientWidth + 1),
      String(width),
    );
  }
  assert((await act('approve', conditions)).every(r => r.error === 'POLICY'));
  assert((await act('publish', conditions)).every(r => r.error));
  await post(
    root + '?locale=' + ja,
    { action: 'publish', ...(await find(policy, '0')) },
    409,
  );
  for (const action of ['approve', 'publish']) {
    const result = await act(action, texts);
    assert(
      result.every(r => !r.error),
      JSON.stringify(result),
    );
  }
  await draft([resource, 'body', '未公開の草稿']);
  await save('help', ja, ['壊れた構造'], 400);
  await approve(
    'help',
    ja,
    (await save('help', ja, ['<b>ご案内</b>\nサイズを確認'])).revision,
  );
  const form = a.getByRole('region', { name: '服务内容审批' });
  await form.getByLabel('内容语言').selectOption(ja);
  await form.getByRole('button', { name: '载入候选' }).press('Enter');
  assert.equal(await form.getByLabel('退换条件').inputValue(), '返品条件');
  const submit = async (area, name) => {
    const response = a.waitForResponse(
      r => r.url().endsWith(endpoint) && r.request().method() === 'PUT',
    );
    await area.getByRole('button', { name, exact: true }).press('Enter');
    const r = await response;
    assert.equal(r.status(), 200, await r.text());
  };
  await submit(form, '保存待审稿');
  const first = await read('returns');
  await approve('returns', ja, first.revision, 401, page.request);
  await source('returns', ['更新测试条件', '更新测试流程']);
  await approve('returns', ja, first.revision, 409);
  const latest = await save('returns', ja, ['返品条件', '返品手順']);
  const blockers = async () =>
    (await get('/api/admin/footer-contacts')).blockers.some(s =>
      s.includes('ja-JP / returns'),
    );
  assert(await blockers());
  await page.context().addCookies([
    { url: base, name: 'locale', value: ja },
    { url: base, name: 'shopping', value: 'GB.USD' },
  ]);
  const main = page.getByRole('main'),
    foot = page.getByRole('contentinfo');
  await page.goto('/ja-JP');
  await foot.getByRole('link', { name: 'ご利用案内' }).press('Enter');
  await main.getByText(/サイズを確認/).waitFor();
  await foot.getByRole('link', { name: 'サイズ案内' }).press('Enter');
  for (const address of ['/ja-JP/pages/size-guide', '/pages/size-guide']) {
    await page.goto(address);
    const article = page.locator('article');
    await article.getByText('まず寸法を測ります').waitFor();
    assert.equal(
      await article.getByAltText('採寸の図').getAttribute('src'),
      '/icons/share.svg',
    );
    assert.doesNotMatch(await article.innerText(), /未公開/);
    await foot.getByText('ご利用案内').waitFor();
    assert.doesNotMatch(await foot.innerText(), /Invisible sample/);
  }
  await page.goto('/shipping');
  await main.getByText(/当前可配送地区/).waitFor();
  await page.goto('/returns');
  await main.getByText('更新测试条件').waitFor();
  await approve('returns', ja, latest.revision);
  assert(!(await blockers()));
  await page.reload();
  await main.getByText('返品手順').waitFor();
  const next = await save('returns', ja, ['新しい条件', '未公開']);
  await page.reload();
  await main.getByText('返品条件').waitFor();
  assert.doesNotMatch(await main.innerText(), /未公開/);
  const withdrawn = await put({
    action: 'withdraw',
    locale: ja,
    slug: 'returns',
    revision: next.revision,
  });
  await approve('returns', ja, withdrawn.revision, 409);
  assert(await blockers());
  await page.reload();
  await main.getByText('更新测试条件').waitFor();
  assert.doesNotMatch(await main.innerText(), /返品条件/);
  const src = await read('returns', zh);
  await put({
    action: 'withdraw',
    locale: zh,
    slug: 'returns',
    revision: src.revision,
  });
  const fresh = await page.context().browser().newContext({ baseURL: base });
  await fresh.addCookies([{ url: base, name: 'locale', value: ja }]);
  const data = await request(fresh.request, 'get', '/api/footer-config');
  assert(!data.policies[ja].returns);
  await fresh.close();
  console.log(
    'E3: service backfill',
    original.length,
    'fields; old link and localized article, image, hidden links, protected help, separate approval, stale drafts, withdrawn fallback OK',
  );
};
