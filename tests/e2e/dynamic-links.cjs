const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const submitLogin = require('./submit-login.cjs');

// Run after A2 has published both packs, against the same isolated server.
module.exports = async ({ prisma: db, customer: p, a, base }) => {
  const {
    id,
    variants: [variant],
  } = await db.product.findUniqueOrThrow({
    where: { sku: 'Slate' },
    include: { variants: true },
  });
  const title = '青いノート';
  const draft = 'Brouillon privé';
  await db.catalogTranslation.createMany({
    data: [
      ['en-US', 'Slate'],
      ['ja-JP', title],
      ['fr-FR', draft],
    ].map(([locale, text]) => ({
      locale,
      text,
      resource: `product:${id}`,
      field: 'name',
      sourceVersion: 'fixture',
      published: locale !== 'fr-FR',
    })),
  });
  await db.storePage.create({
    data: {
      slug: 'notebook',
      scope: 'store',
      locale: 'ja-JP',
      published: 1,
      versions: {
        create: {
          version: 1,
          title: 'ノートの使い方',
          body: '使い方',
          image: '/icons/web-icon.svg',
          alt: 'ノート',
          order: 1,
          author: 'fixture',
          header: true,
          footer: true,
        },
      },
    },
  });
  const map = async () => (await p.request.get('/sitemap.xml')).text();
  const before = await map();
  const path = '/ja-JP/products/slate';
  assert(before.includes(path));
  assert(!before.includes('/fr-FR/products/slate'));
  assert(!before.includes('/ja-JP/categories/office'));
  const requests = [];
  p.on('request', r => requests.push(new URL(r.url()).pathname));
  const ctx = p.context();
  await ctx.addCookies([{ name: 'shopping', value: 'US.USD', url: base }]);
  const query = `?variant=${variant.id}&search=Slate&tag=a&tag=b&page=2`;
  const old = '/products/' + id + query + '&lang=en-US';
  await p.goto(old);
  const selected = page =>
    page.getByRole('button', { name: /Sky/, pressed: true }).first().waitFor();
  await selected(p);
  await p
    .getByRole('button', { name: 'Change language' })
    .first()
    .press('Enter');
  await p.getByRole('menuitem', { name: '日本語' }).press('Enter');
  await p.waitForURL(base + path + query);
  await selected(p);
  await p.getByRole('heading', { name: title, exact: true }).first().waitFor();
  assert.equal(
    (await ctx.cookies()).find(c => c.name === 'shopping').value,
    'US.USD',
  );
  await p.reload();
  await selected(p);
  await p.goBack();
  await p.locator('html[lang="en-US"]').waitFor();
  const guest = await ctx
    .browser()
    .newContext({ baseURL: base, viewport: { width: 390, height: 844 } });
  guest.setDefaultTimeout(10000);
  await guest.route('**/*', r =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  try {
    const page = await guest.newPage();
    const prefetch = await guest.request.get('/ja-JP', {
      headers: { purpose: 'prefetch', 'sec-fetch-dest': 'document' },
    });
    assert.equal(prefetch.status(), 200);
    assert(!(await guest.cookies()).some(c => c.name === 'locale'));
    const result = await page.goto(path + query);
    assert.equal(result.status(), 200);
    const html = await result.text();
    assert(html.includes(title));
    assert(!html.includes(draft));
    await page.locator('html[lang="ja-JP"]').waitFor();
    await selected(page);
    assert.equal(await page.locator('link[hreflang="fr-FR"]').count(), 0);
    assert(
      (await page.locator('link[rel=canonical]').getAttribute('href')).endsWith(
        path,
      ),
    );
    assert(
      (
        await page.locator('meta[property="og:title"]').getAttribute('content')
      ).includes(title),
    );
    await page.setViewportSize({ width: 1280, height: 844 });
    const email = `${randomUUID()}@example.invalid`,
      password = randomUUID();
    assert.equal(
      (
        await guest.request.post('/api/auth/register', {
          data: { email, password, name: 'Locale test' },
        })
      ).status(),
      201,
    );
    await page
      .getByRole('button', {
        name: require('../../docs/language-packs/ja-JP.json').auth.login,
        exact: true,
      })
      .first()
      .click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    await submitLogin(page, base);
    assert.equal(page.url(), base + path + query);
    await selected(page);
    await page.goto('/cart');
    await page.goBack();
    await selected(page);
  } finally {
    await guest.close();
  }
  for (const url of [
    '/ja-JP/products',
    '/ja-JP/categories/office',
    '/ja-JP/pages/notebook',
    '/ja-JP/deals',
    '/ja-JP',
  ]) {
    assert.equal((await p.goto(url)).status(), 200, url);
    await p.locator('html[lang="ja-JP"]').waitFor();
  }
  await p.goto('/products?lang=zh-CN');
  await p.locator('html[lang="zh-CN"]').waitFor();
  await a.goto(path);
  await a.goto('/admin/settings');
  await a.getByLabel('ja-JP 发布状态').waitFor();
  await a.goBack();
  await a.locator('html[lang="ja-JP"]').waitFor();
  await a.goto('/admin/settings');
  await a.getByLabel('ja-JP 发布状态').selectOption('disabled');
  const save = a.waitForResponse(
    r =>
      r.url() === base + '/api/admin/settings' &&
      r.request().method() === 'PUT',
  );
  await a.getByRole('button', { name: '保存设置', exact: true }).press('Enter');
  assert.equal((await save).status(), 200);
  const after = await map();
  assert(!after.includes('/ja-JP/'));
  assert(after.includes('/en-US/products/slate'));
  for (const url of [
    path,
    '/xx-XX/products/slate',
    '/english-unknown/products/slate',
  ]) {
    const response = await p.request.get(url, { maxRedirects: 0 });
    assert.equal(response.status(), 404, url);
    assert.equal(response.headers()['x-robots-tag'], 'noindex');
  }
  await db.product.update({ where: { id }, data: { status: 'ARCHIVED' } });
  assert.equal((await p.request.get('/en-US/products/slate')).status(), 404);
  assert(!requests.some(path => path.includes('/translate')));
  console.log(
    'A3: ID → ja slug + SKU/filters, anonymous SSR, login, back, pages/deals, prefetch, sitemap withdrawal and 404 OK',
  );
};
