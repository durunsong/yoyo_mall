const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const [locale, retry] of [
      ['zh-CN', '重试'],
      ['en-US', 'Retry'],
    ]) {
      const p = await b.newPage({ locale });
      p.setDefaultTimeout(7500);
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      let profiles = 0,
        release;
      const slow = new Promise(r => (release = r));
      await p.route('**/*', async r => {
        const u = new URL(r.request().url());
        if (u.origin !== 'http://127.0.0.1:35010') return r.abort();
        if (u.pathname === '/api/auth/session') {
          await slow;
          return r.fulfill({
            json: {
              user: {
                id: 'b',
                name: 'B',
                email: 'b@example.invalid',
                role: 'CUSTOMER',
              },
              expires: '2099-01-01T00:00:00Z',
            },
          });
        }
        if (u.pathname === '/api/user/profile')
          return ++profiles === 1
            ? r.fulfill({ status: 503, json: { error: 'unavailable' } })
            : r.fulfill({
                json: { name: 'B', id: 'b', email: 'b@example.invalid' },
              });
        return r.continue();
      });
      await p.addInitScript(
        locale => localStorage.setItem('locale', locale),
        locale,
      );
      await p.goto('http://127.0.0.1:35010/account/settings', {
        waitUntil: 'domcontentloaded',
      });
      try {
        await p.getByRole('status').getByText(locale === 'zh-CN' ? '正在加载' : 'Loading', { exact: true }).first().waitFor();
        release();
        const button = p.getByRole('button', { name: retry, exact: true });
        await button.waitFor();
        for (
          let i = 0;
          i < 60 &&
          !(await button.evaluate(el => el === document.activeElement));
          i++
        )
          await p.keyboard.press('Tab');
        assert(await button.evaluate(el => el === document.activeElement));
        await p.keyboard.press('Enter');
        await p.locator('input[value="b@example.invalid"]').waitFor();
        assert.equal(profiles, 2);
        assert.deepEqual(errors, []);
        console.log(
          locale,
          'slow session, 503, Tab + Enter, current user data OK',
        );
      } catch (e) {
        console.log(
          (await p.locator('body').innerText()).slice(0, 320),
          errors.slice(0, 2),
        );
        throw e;
      }
      await p.close();
    }
  } finally {
    await b.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
