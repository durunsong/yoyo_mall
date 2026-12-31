const assert = require('node:assert/strict');

// Hold the initial read, not a timer: a fast local response must not hide a missing skeleton.
module.exports = async function checkAdminContent(page, orderId) {
  const routes = [
    ['dashboard', 'analytics'],
    ['products', '/api/products'],
    ['products?view=translations', '/api/categories'],
    ['orders', 'orders'],
    [`orders/${orderId}`, `orders/${orderId}`],
    ['users', 'users'],
    ['promotions'], // Server rendered; no browser-side read.
    ['newsletter', 'audiences'],
    ['email', 'email/logs'],
    ['home-config', 'home-config'],
    ['home-config/banners', 'home-banners'],
    ['footer-config', 'footer-sections'],
    ['translations', 'translations'],
    ['analytics', 'analytics'],
    ['notifications', 'notifications'],
    ['settings', 'settings'],
  ];
  const widths = [1920, 1024, 375, 320];
  const viewport = page.viewportSize();
  const main = page.locator('main:visible');
  const skeleton = main
    .locator('[role="status"] .skeleton-wave:visible')
    .first();
  async function checkEdges(path, width) {
    await page.setViewportSize({ width, height: 850 });
    const edges = await main.evaluate(el => {
      const nav = el.querySelector(':scope > nav');
      const crumb = nav.getBoundingClientRect();
      const root = [...el.children].find(
        node => node !== nav && node.offsetHeight,
      );
      const content =
        root.getAttribute('role') === 'status'
          ? (root.querySelector(':scope > [aria-hidden="true"]') ?? root)
          : root;
      const box = content.getBoundingClientRect();
      const css = getComputedStyle(content);
      const hint = content === root && root.getAttribute('role') === 'status';
      return [
        box.left + (hint ? 0 : parseFloat(css.paddingLeft)) - crumb.left,
        crumb.right - box.right + parseFloat(css.paddingRight),
        box.top + parseFloat(css.paddingTop) - crumb.bottom,
        document.documentElement.scrollWidth - innerWidth,
        crumb.left - el.getBoundingClientRect().left,
        el.getBoundingClientRect().right - crumb.right,
      ].map(Math.round);
    });
    const inset = width < 640 ? 12 : 24;
    assert.deepEqual(
      edges,
      [0, 0, 16, 0, inset, inset],
      `${path} at ${width}px: ${edges}`,
    );
  }
  try {
    for (const [source, target] of [
      ['/admin', '/admin/dashboard'],
      ['/admin/products-shadcn', '/admin/products'],
    ]) {
      await page.goto(source);
      await page.waitForURL(`**${target}`);
      await main.locator('h1:visible').first().waitFor();
    }
    for (const [path, read] of routes) {
      const match = url =>
        url.pathname === (read?.startsWith('/') ? read : `/api/admin/${read}`);
      let release;
      const gate = new Promise(resolve => {
        release = resolve;
      });
      if (read) {
        await page.route(match, async route => {
          await gate;
          await route.continue();
        });
      }
      try {
        await page.setViewportSize({ width: 1920, height: 850 });
        await Promise.all([
          read && page.waitForRequest(r => match(new URL(r.url()))),
          page.goto(`/admin/${path}`, { waitUntil: 'domcontentloaded' }),
        ]);
        if (read) {
          await skeleton.waitFor();
          for (const width of widths) await checkEdges(path, width);
        }
      } finally {
        release();
      }
      await main.locator('h1:visible').first().waitFor();
      await skeleton.waitFor({ state: 'hidden' });
      if (read) await page.unroute(match);
      for (const width of [...widths].reverse()) await checkEdges(path, width);
    }
  } finally {
    await page.setViewportSize(viewport);
  }
};
