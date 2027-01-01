// Local production build on :35019; only the isolated review database.
const { chromium } = require('playwright');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_history_test');
assert.equal(process.env.YOYO_HISTORY_TEST, '1');
const prisma = createPrisma();
const base = 'http://127.0.0.1:35019';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const zh of [false, true]) {
      const ctx = await browser.newContext({
        baseURL: base,
        viewport: { width: 1280, height: 900 },
      });
      ctx.setDefaultTimeout(10000);
      await ctx.route('**/*', r => {
        const u = new URL(r.request().url());
        return u.origin === base && !u.pathname.startsWith('/_next/image')
          ? r.continue()
          : r.abort();
      });
      const page = await ctx.newPage();
      const go = path => page.goto(path, { waitUntil: 'domcontentloaded' });
      const email = randomUUID() + '@example.invalid',
        password = randomUUID();
      assert.equal(
        (
          await ctx.request.post('/api/auth/register', {
            data: { email, password, name: 'Reviewer' },
          })
        ).status(),
        201,
      );
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      const other = await prisma.user.create({
        data: { email: randomUUID() + '@example.invalid' },
      });
      const prefix = 'History-' + randomUUID().slice(0, 7);
      const rows = [];
      for (let i = 0; i < 24; i++)
        rows.push(
          await prisma.order.create({
            data: {
              userId: i === 23 ? other.id : user.id,
              orderNumber: prefix + '-' + i,
              createdAt: new Date(i * 1000),
              status: i === 1 ? 'SHIPPED' : 'PENDING',
              currency: i === 0 ? 'JPY' : 'USD',
              subtotal: 1200,
              totalAmount: 1200,
              items: {
                create: {
                  productSnapshot: {
                    name: i === 0 || i === 23 ? 'Old Camera' : 'Glasses',
                  },
                  quantity: 1,
                  unitPrice: 1200,
                  totalPrice: 1200,
                },
              },
            },
          }),
        );
      await prisma.systemSettings.upsert({
        where: { id: 'global' },
        create: { defaultCurrency: 'EUR' },
        update: { defaultCurrency: 'EUR' },
      });
      await go('/en-US');
      await page
        .getByRole('button', { name: 'Login', exact: true })
        .first()
        .click();
      await page.fill('#login-email', email);
      await page.fill('#login-password', password);
      // Authentication reloads the document; a cart response alone can race that navigation.
      const reload = page.waitForEvent('framenavigated', frame => frame === page.mainFrame());
      const ready = page.waitForResponse(r => r.url() === base + '/api/cart');
      await page.locator('form:has(#login-email) button[type=submit]').click();
      await Promise.all([ready, reload]);
      await page.waitForLoadState('domcontentloaded');
      if (zh) {
        await page.setViewportSize({ width: 390, height: 844 });
        await go('/zh-CN');
      }
      await go('/account/orders');
      const main = page.locator('main');
      const act = el => el.press('Enter');
      const button = name => main.getByRole('button', { name, exact: true });
      const all = main.getByRole('tab', {
        name: zh ? '全部 (23)' : 'All (23)',
        exact: true,
      });
      await all.waitFor();
      assert.equal(
        await main.getByText(prefix + '-23', { exact: false }).count(),
        0,
      );
      await main.getByText('$1,200.00', { exact: true }).first().waitFor();
      await act(main.getByRole('link', { name: '2', exact: true }));
      const old = main.getByText('Old Camera', { exact: true });
      await old.waitFor();
      const last = main.locator('#order-' + rows[0].id);
      await last.getByText('¥1,200', { exact: true }).first().waitFor();
      assert.equal(
        await last.locator('a[href^="/checkout?orderId="]').count(),
        1,
      );
      await act(
        last.getByRole('link', { name: zh ? '查看详情' : 'View Details' }),
      );
      await page.waitForURL('**/account/orders/' + rows[0].id + '?page=2');
      await old.waitFor();
      await main.getByText('¥1,200', { exact: true }).first().waitFor();
      await page.goBack();
      await old.waitFor();
      assert.equal(new URL(page.url()).searchParams.get('page'), '2');
      await page.waitForFunction(() => {
        const r = document
          .querySelector('main [id^="order-"]:last-of-type')
          ?.getBoundingClientRect();
        return r && r.top < innerHeight && r.bottom > 0;
      });
      const input = main.getByRole('textbox').first();
      const search = async q => {
        await input.fill(q);
        await act(input);
        await page.waitForURL(url => url.searchParams.get('search') === q);
      };
      await search('camera');
      await old.waitFor();
      assert.equal(await main.locator('[id^="order-"]').count(), 1);
      await search(prefix + '-0');
      await old.waitFor();
      await search('nothing');
      await main
        .getByText(zh ? '没有符合条件的订单' : 'No matching orders')
        .waitFor();
      await act(button(zh ? '重置筛选' : 'Reset filters'));
      await all.waitFor();
      let release;
      const delay = new Promise(ok => {
        release = ok;
      });
      await page.route(
        '**/api/orders?status=PENDING',
        async r => {
          const response = await r.fetch();
          await delay;
          await r.fulfill({ response }).catch(() => {});
        },
        { times: 1 },
      );
      const pending = page.waitForRequest('**/api/orders?status=PENDING');
      await act(
        main.getByRole('tab', { name: zh ? /待付款/ : /Pending Payment/ }),
      );
      await pending;
      await act(main.getByRole('tab', { name: zh ? /已发货/ : /Shipped/ }));
      await main.locator('#order-' + rows[1].id).waitFor();
      release();
      await all.waitFor();
      assert.equal(await main.locator('[id^="order-"]').count(), 1);
      await page.route(
        '**/api/orders?status=SHIPPED&search=Glasses',
        r => r.abort('timedout'),
        { times: 1 },
      );
      await search('Glasses');
      await main.getByRole('alert').waitFor();
      assert.equal(await input.inputValue(), 'Glasses');
      await act(button(zh ? '重新加载' : 'Try again'));
      await main.locator('#order-' + rows[1].id).waitFor();
      console.log(
        zh ? 'zh-CN 390px' : 'en-US desktop',
        '23 + outsider, page 2, snapshot and JPY, back, empty/reset, race and timeout recovery OK',
      );
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
