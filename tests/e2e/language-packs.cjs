const assert = require('node:assert/strict');
const fs = require('node:fs');
module.exports = async ({ a, ctx, customer, base, member, prisma, before }) => {
  const url = '/api/admin/settings/language-packs?locale=';
  const path = code => url + code;
  const ja = 'ja-JP',
    fr = 'fr-FR';
  await prisma.systemSettings.update({ where: { id: 'global' }, data: before });
  const open = async code => {
    await a.goto('/admin/settings');
    await a.getByRole('button', { name: `管理语言包 ${code}` }).press('Enter');
    await a.getByLabel(`导入语言包 ${code}`).waitFor();
  };
  const upload = async (code, content, status = 200) => {
    const pending = a.waitForResponse(
      r => r.url() === base + path(code) && r.request().method() === 'POST',
    );
    await a.getByLabel(`导入语言包 ${code}`).setInputFiles({
      name: 'pack.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(content)),
    });
    const res = await pending;
    assert.equal(res.status(), status);
    return res.json();
  };
  const publish = async code => {
    const pending = a.waitForResponse(
      r => r.url() === base + path(code) && r.request().method() === 'POST',
    );
    await a
      .getByRole('button', { name: `发布所选版本 ${code}` })
      .press('Enter');
    const res = await pending;
    assert.equal(res.status(), 200);
    const data = await res.json();
    await a.getByText(`当前版本：${data.live}`, { exact: true }).waitFor();
    return data;
  };
  const japanese = require('../../docs/language-packs/ja-JP.json');
  const fullFrench = require('../../docs/language-packs/fr-FR.json');
  const french = structuredClone(fullFrench);
  delete french.navigation.language;
  await open(fr);
  assert.equal((await customer.request.get(path(fr))).status(), 401);
  assert.equal(
    (
      await member.request.post(path(fr), {
        data: { action: 'import', content: french },
      })
    ).status(),
    403,
  );
  assert.equal((await ctx.request.post(path(fr), { data: '{' })).status(), 400);
  const bad = structuredClone(french);
  delete bad.checkout.result.login;
  bad.navigation.unread = '{{wrong}}';
  await upload(fr, bad, 422);
  for (const key of ['checkout.result.login', 'navigation.unread'])
    await a.getByText(key, { exact: true }).waitFor();
  const draft = await upload(fr, french);
  assert.deepEqual(draft.report.missing, ['navigation.language']);
  assert.equal(
    draft.report.dictionaries.navigation.language,
    require('../../public/locales/zh-CN/navigation.json').language,
  );
  await a.getByText('Votre panier est vide', { exact: true }).waitFor();
  const download = a.waitForEvent('download');
  await a.getByRole('link', { name: '导出缺项' }).click();
  assert.deepEqual(
    JSON.parse(fs.readFileSync(await (await download).path(), 'utf8')),
    ['navigation.language'],
  );
  assert.equal(
    (await customer.request.get('/locales/fr-FR/cart')).status(),
    404,
  );
  await publish(fr);
  await open(ja);
  const first = await upload(ja, japanese);
  assert.deepEqual(first.report.missing, []);
  await publish(ja);
  assert.equal(
    (await customer.request.get('/locales/ja-JP/cart')).status(),
    404,
  );
  await a.getByLabel('ja-JP 发布状态').selectOption('published');
  await a.getByLabel('fr-FR 发布状态').selectOption('published');
  const save = a.waitForResponse(
    r =>
      r.url() === base + '/api/admin/settings' &&
      r.request().method() === 'PUT',
  );
  await a.getByRole('button', { name: '保存设置', exact: true }).press('Enter');
  assert.equal((await save).status(), 200);
  const requests = [];
  customer.on('request', r => requests.push(new URL(r.url()).pathname));
  const check = async (code, pack, id) => {
    const response = await customer.goto('/' + code);
    assert.equal(response.status(), 200);
    const html = await response.text();
    assert(html.includes(pack.navigation.openCart));
    assert(
      !html.includes(code === ja ? french.cart.empty : japanese.cart.empty),
    );
    await customer
      .locator(`html[lang="${code}"][data-language-version^="${id}"]`)
      .waitFor();
    await customer
      .getByRole('button', { name: pack.navigation.openCart })
      .first()
      .waitFor();
    await customer
      .getByRole('button', {
        name: pack.navigation.changeLanguage,
        exact: true,
      })
      .first()
      .waitFor({ timeout: 8000 });
    const res = await customer.request.get(`/locales/${code}/cart`);
    assert.equal(res.status(), 200);
    assert(res.headers()['x-language-version'].startsWith(id));
    assert.equal((await res.json()).empty, pack.cart.empty);
    await customer.goto('/cart');
    await customer.getByRole('heading', { name: pack.cart.empty }).waitFor();
    await customer.reload();
    await customer.getByRole('heading', { name: pack.cart.empty }).waitFor();
    await customer.goto('/checkout');
    await customer
      .getByRole('button', { name: pack.auth.login, exact: true })
      .last()
      .click();
    await customer
      .getByRole('dialog')
      .getByText(pack.auth.login, { exact: true })
      .first()
      .waitFor();
  };
  await check(ja, japanese, first.id);
  await check(fr, french, draft.id);
  await customer.goto('/cart');
  await customer
    .getByRole('button', {
      name: french.navigation.changeLanguage,
      exact: true,
    })
    .first()
    .press('Enter');
  await customer.getByRole('menuitem', { name: '日本語' }).press('Enter');
  await customer.getByRole('heading', { name: japanese.cart.empty }).waitFor();
  assert.equal(
    (await (await customer.request.get('/locales/fr-FR/navigation')).json())
      .language,
    require('../../public/locales/zh-CN/navigation.json').language,
  );
  await open(fr);
  const complete = await upload(fr, fullFrench);
  assert.deepEqual(complete.report.missing, []);
  await a.getByText(/缺项 0 · 回退/).waitFor();
  await publish(fr);
  await check(fr, fullFrench, complete.id);
  await open(ja);
  const revised = structuredClone(japanese);
  revised.cart.empty = '買い物かごは空です';
  revised.navigation.openCart = '買い物かごを開く';
  const second = await upload(ja, revised);
  await check(ja, japanese, first.id);
  await publish(ja);
  await check(ja, revised, second.id);
  assert.equal(
    (
      await ctx.request.post(path(ja), {
        data: { action: 'publish', id: first.id, revision: 1 },
      })
    ).status(),
    409,
  );
  await a.getByLabel('预览历史版本 ja-JP').selectOption(first.id);
  await a.getByText(japanese.cart.empty, { exact: true }).waitFor();
  await publish(ja);
  await check(ja, japanese, first.id);
  assert(
    !requests.some(p => p.startsWith('/api/admin') || p.includes('/translate')),
  );
  assert.equal(
    (await customer.request.get('/locales/ja-JP/admin')).status(),
    404,
  );
  console.log(
    'A2: invalid and private packs, export, ja/fr SSR, cart, checkout/login, publish, stale rejection and rollback OK',
  );
};
