const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
module.exports = async ({ prisma, email, a, ctx, login, localOnly, order }) => {
  const base = new URL(a.url()).origin;
  const pending = await prisma.order.create({
    data: {
      orderNumber: randomUUID(),
      user: { connect: { email } },
      status: 'PENDING',
      subtotal: 20,
      totalAmount: 20,
    },
  });
  const broken = await prisma.order.create({
    data: {
      orderNumber: randomUUID(),
      user: { connect: { email } },
      status: 'CONFIRMED',
      subtotal: 40,
      totalAmount: 40,
      payments: {
        create: {
          amount: 40,
          currency: 'USD',
          provider: 'stripe',
          paymentMethod: 'CREDIT_CARD',
          status: 'COMPLETED',
        },
      },
    },
  });
  const goto = path => a.goto(path, { waitUntil: 'domcontentloaded' });
  await goto('/admin/dashboard');
  const link = a.locator('main a[href="/admin/orders?status=PENDING"]');
  await link.waitFor();
  assert.equal(
    Number(await link.locator('strong').innerText()),
    await prisma.order.count({ where: { status: 'PENDING' } }),
  );
  const menu = a.getByRole('navigation', { name: '后台导航' });
  const urls = await menu
    .locator('a')
    .evaluateAll(links => links.map(x => x.getAttribute('href')));
  assert(urls.length >= 13 && new Set(urls).size === urls.length);
  for (const path of urls)
    assert.equal((await ctx.request.get(path)).status(), 200, path);
  for (const status of ['PENDING', 'ACTIVE', 'DELIVERED']) {
    const r = await ctx.request.get(`/api/admin/orders?status=${status}`);
    assert.equal(r.status(), 200);
    const data = await r.json();
    const queue = a.locator(
      `main a[href="/admin/orders?status=${status}"] strong`,
    );
    assert.equal(Number(await queue.innerText()), data.pagination.total);
    assert(
      data.data.every(row =>
        status === 'ACTIVE'
          ? ['CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(row.status)
          : row.status === status,
      ),
    );
  }
  await link.press('Enter');
  await a
    .locator('tbody')
    .getByText(pending.orderNumber, { exact: true })
    .first()
    .waitFor();
  assert.equal(
    await a
      .locator('tbody')
      .getByText(order.orderNumber, { exact: true })
      .count(),
    0,
  );
  await a.reload();
  await a
    .locator('tbody')
    .getByText(pending.orderNumber, { exact: true })
    .first()
    .waitFor();
  await a.goBack();
  const viewport = a.viewportSize();
  await a.setViewportSize({ width: 320, height: 800 });
  const panel = a.getByRole('region', { name: '原币核对' });
  const summary = panel.locator('summary').filter({ hasText: '待核对' });
  await summary.press('Enter');
  const orderRow = panel
    .locator(`a[href="/admin/orders/${broken.id}"]`)
    .first();
  await orderRow.waitFor();
  for (const target of [summary, orderRow]) {
    const box = await target.boundingBox();
    assert(
      box.height >= 44,
      'Disclosure and order rows need a full tap target',
    );
    assert(box.x >= 0 && box.x + box.width <= 320, 'Record exceeds viewport');
  }
  assert.equal(
    await summary.evaluate(el => getComputedStyle(el).listStyleType),
    'none',
  );
  assert.equal(
    await orderRow.evaluate(el => getComputedStyle(el).textDecorationLine),
    'none',
  );
  await summary.press('Space');
  assert(await orderRow.isHidden());
  await a.setViewportSize(viewport);
  await summary.click();
  await orderRow.press('Enter');
  await a.waitForURL('**/admin/orders/' + broken.id);
  await menu.locator('[aria-current="page"][href="/admin/orders"]').waitFor();
  await menu.getByText('首页配置', { exact: true }).press('Enter');
  await a.waitForURL('**/admin/home-config');
  await a.reload();
  await menu
    .locator('[aria-current="page"][href="/admin/home-config"]')
    .waitFor();
  await menu.getByText('商品管理', { exact: true }).click();
  await a.getByPlaceholder('搜索分类...').filter({ visible: true }).waitFor();
  const search = a.getByRole('textbox', { name: '后台搜索' });
  await search.fill('商品翻译');
  await a.getByRole('button', { name: /商品翻译/ }).waitFor();
  await search.press('ArrowDown');
  await search.press('Enter');
  await a.waitForURL('**/admin/products?view=translations');
  await a
    .getByRole('button', { name: '编辑商品 A', exact: true })
    .first()
    .click();
  await a.getByRole('button', { name: '编辑译文' }).click();
  await a.getByLabel('译文语言').waitFor();
  await a.keyboard.press('Escape');
  await goto('/admin/settings#payment');
  await a.getByRole('tab', { name: '支付设置', selected: true }).waitFor();
  await search.fill('网站设置');
  await a.getByRole('button', { name: /网站设置/ }).click();
  await a.getByRole('tab', { name: '网站设置', selected: true }).waitFor();
  await ctx.addCookies([{ name: 'locale', value: 'en-US', url: base }]);
  await a.setViewportSize({ width: 390, height: 844 });
  await a.route('**/api/admin/analytics?*', r => r.abort('timedout'), {
    times: 1,
  });
  await goto('/admin/dashboard');
  await a.getByRole('alert').filter({ hasText: /Could not load statistics|Unavailable/ }).waitFor();
  assert.equal(await link.count(), 0);
  await a.getByRole('button', { name: 'Retry' }).press('Enter');
  await link.waitFor();
  await link.press('Enter');
  await a
    .locator('tbody')
    .getByText(pending.orderNumber, { exact: true })
    .first()
    .waitFor();
  const open = a.getByRole('button', { name: 'Open navigation' });
  await open.press('Enter');
  const drawer = a.getByRole('dialog');
  await drawer
    .locator('a[aria-current="page"][href="/admin/orders"]')
    .waitFor();
  const category = drawer.getByRole('button', { name: 'Orders', exact: true });
  await category.press('Enter');
  assert.equal(await category.getAttribute('aria-expanded'), 'false');
  await a.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden' });
  await a.waitForFunction(
    () =>
      document.activeElement.getAttribute('aria-label') === 'Open navigation',
  );
  const record = await prisma.product.findFirstOrThrow({
    where: { name: 'A' },
  });
  await prisma.product.create({
    data: {
      name: 'Another product',
      slug: randomUUID(),
      sku: randomUUID(),
      price: 1,
      categoryId: record.categoryId,
    },
  });
  const lookup = a.getByRole('textbox', { name: 'Admin search' });
  const extra = await prisma.user.create({
    data: { email: randomUUID() + '@example.invalid', name: 'Other user' },
  });
  await lookup.fill(email);
  await a.getByRole('button', { name: /Shipping Test.*user/i }).click();
  await a.waitForURL('**/admin/users?id=*');
  await a
    .getByRole('row', { name: /Shipping Test.*管理员/ })
    .first()
    .waitFor();
  await a.locator('tbody').getByText(email, { exact: true }).waitFor();
  assert.equal(
    await a.locator('tbody').getByText(extra.email, { exact: true }).count(),
    0,
  );
  await lookup.fill(record.sku);
  await a.getByRole('button', { name: /SKU:/ }).click();
  await a
    .getByRole('button', { name: '编辑商品 A', exact: true })
    .first()
    .waitFor();
  assert.equal(
    await a.getByRole('button', { name: '编辑商品 Another product' }).count(),
    0,
  );
  const other = await ctx.browser().newContext({ baseURL: base });
  try {
    await other.route('**/*', localOnly);
    const p = await other.newPage();
    for (const code of [401, 403]) {
      if (code === 403) await login(p, other);
      for (const path of [
        '/admin/dashboard',
        '/admin/products',
        '/admin/home-config',
      ]) {
        const resp = await p.goto(path);
        assert.equal(resp.status(), 404);
        assert.equal(await p.locator('a[href="/admin/orders"]').count(), 0);
      }
      for (const path of [
        'search?q=商品',
        'analytics?period=7',
        'orders?status=PENDING',
      ]) {
        const r = await other.request.get('/api/admin/' + path);
        assert.equal(r.status(), code);
        assert(!(await r.text()).includes(pending.orderNumber));
      }
    }
  } finally {
    await other.close();
  }
  console.log(
    'Admin navigation: linked counts, exception, bookmarks, translations, keyboard, en/zh retry, anonymous/customer denial',
  );
};
