// Run with the local storefront on port 35009 (same as store-service.cjs).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ locale: 'en-US' });
    const email = 'support@yoyo-mall.vercel.app';
    await page.route('**/api/footer-config*', route =>
      route.fulfill({
        json: {
          sections: [],
          socials: [],
          contacts: [
            { id: 'email', type: 'email', value: email },
            {
              id: 'long',
              type: 'email',
              value: 'a'.repeat(56) + '@example.org',
            },
          ],
        },
      }),
    );
    await page.goto('http://127.0.0.1:35009/support');
    const footer = page.getByRole('contentinfo');
    const link = footer.getByRole('link', { name: email });
    await link.waitFor();
    for (const width of [1440, 1024, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(
        await footer.evaluate(el => el.scrollWidth <= el.clientWidth),
        `Footer overflows at ${width}px`,
      );
      if (width >= 1024) {
        const lines = await link.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects().length;
        });
        assert.equal(lines, 1, `Footer email wraps at ${width}px`);
      }
    }
  } finally {
    await browser.close();
  }
})();
