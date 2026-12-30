const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const uri = new URL(process.env.DATABASE_URL);
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_upgrade_test');
assert.equal(process.env.YOYO_UPGRADE_TEST, '1');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const baseURL = 'http://127.0.0.1:35042';
    const page = await browser.newPage({ baseURL });
    await page.route('**/*', r =>
      new URL(r.request().url()).origin === baseURL ? r.continue() : r.abort(),
    );
    for (const path of [
      '/products/old-shelf',
      '/zh-CN/products/legacy-shelf',
      '/en-US/products/legacy-shelf',
    ]) {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      await page
        .getByRole('heading', { name: '旧书架' })
        .first()
        .waitFor({ timeout: 8000 });
      const { data } = await (
        await page.request.get('/api/products/old-shelf')
      ).json();
      assert.deepEqual(
        [data.id, data.availableQuantity, data.currency],
        ['old-shelf', 4, 'USD'],
      );
    }
  } finally {
    await browser.close();
  }
})();
