// Credentials login reloads the document. The cart can respond before that
// navigation commits, so waiting only for /api/cart races the next page.goto.
module.exports = async function submitLogin(page, base) {
  await Promise.all([
    page.waitForEvent('framenavigated', frame => frame === page.mainFrame()),
    page.waitForResponse(r => r.url() === base + '/api/cart' && r.status() === 200),
    page.locator('form:has(#login-email) button[type=submit]').click(),
  ]);
  await page.waitForLoadState('domcontentloaded');
};
