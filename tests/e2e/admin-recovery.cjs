const assert = require('node:assert/strict');

module.exports = async function checkAdminRecovery(page, orderId) {
  const main = page.getByRole('main');
  const alert = main.getByRole('alert');
  const goto = path =>
    page.goto(`/admin/${path}`, { waitUntil: 'domcontentloaded' });
  const viewport = page.viewportSize();
  for (const [path, api, failure, recovered] of [
    [
      `orders/${orderId}`,
      `admin/orders/${orderId}`,
      /订单详情加载失败|Could not load order details/,
      '订单详情',
    ],
    ['orders?status=ACTIVE', 'admin/orders', '订单列表加载失败', '订单管理'],
    ['users', 'admin/users', '用户列表加载失败', '总用户数'],
    ['products', 'products', '商品列表加载失败', '总商品数'],
    ['products', 'categories', '商品分类加载失败', '分类管理'],
    [
      'newsletter',
      'admin/newsletter/subscribers',
      '订阅者加载失败',
      '总订阅数',
    ],
    ['settings', 'admin/settings', '系统设置加载失败', '系统设置'],
    ['settings#announcements', 'announcements', '公告加载失败', '保存轮播设置'],
    ['home-config', 'admin/home-config', '首页配置加载失败', '首页配置'],
    [
      'home-config/banners',
      'admin/home-banners',
      '轮播图加载失败',
      '轮播图管理',
    ],
    [
      'footer-config',
      'admin/footer-sections',
      '页脚区块加载失败',
      'Footer区块列表',
    ],
    ['analytics', 'admin/analytics', '统计数据加载失败', '数据分析'],
  ]) {
    const match = url =>
      url.pathname === `/api/${api}` &&
      (api !== 'announcements' || url.searchParams.has('manage'));
    await page.route(match, route =>
      route.fulfill({ status: 503, json: { success: false } }),
    );
    if (path.includes('#')) await goto('dashboard');
    await goto(path);
    const error = alert.filter({ hasText: failure });
    await error.waitFor();
    assert.equal(await main.getByText('页面暂时无法加载').count(), 0, path);
    await page.getByRole('navigation', { name: '后台导航' }).waitFor();
    if (path === 'settings')
      assert.equal(await main.locator('input').count(), 0);
    if (path.startsWith('orders/'))
      assert.equal(await main.getByText('订单不存在').count(), 0);
    if (path === 'newsletter')
      assert.equal(await main.getByText('暂无订阅者').count(), 0);
    if (path === 'users') {
      const filtered = page.waitForResponse(
        res => new URL(res.url()).searchParams.get('search') === 'recover',
      );
      await main.getByPlaceholder(/搜索用户/).fill('recover');
      await filtered;
      await error.waitFor();
    }
    await page.unroute(match);
    const request = page.waitForRequest(
      req => req.method() === 'GET' && match(new URL(req.url())),
    );
    await error.getByRole('button', { name: '重新加载' }).click();
    const url = new URL((await request).url());
    if (path === 'users')
      assert.equal(url.searchParams.get('search'), 'recover');
    if (api === 'admin/orders')
      assert.equal(url.searchParams.get('status'), 'ACTIVE');
    await error.waitFor({ state: 'hidden' });
    await main.getByText(recovered, { exact: true }).last().waitFor();
  }
  await goto('orders/missing-order');
  await alert.getByText('订单不存在').waitFor();
  await alert.getByRole('link', { name: '返回订单列表' }).click();
  await page.waitForURL('**/admin/orders');

  // An invalid row throws during render, outside the request's try/catch.
  await page.route(
    '**/api/admin/analytics?*',
    async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.data.latestOrders = [null];
      await route.fulfill({ json });
    },
    { times: 1 },
  );
  await goto('analytics');
  await alert.getByText('当前页面显示异常').waitFor();
  for (const width of [320, 1024, 1920]) {
    await page.setViewportSize({ width, height: 850 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width >= 1024)
      await page.getByRole('navigation', { name: '后台导航' }).waitFor();
    else await page.getByRole('button', { name: '打开导航' }).waitFor();
  }
  await page.setViewportSize(viewport);
  await alert.getByRole('button', { name: '重新加载' }).click();
  await main.getByRole('heading', { name: '数据分析' }).waitFor();
};
