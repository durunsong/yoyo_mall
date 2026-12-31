const assert = require('node:assert/strict');

// Run on a storefront page after hydration. Never send real mail.
exports.newsletter = async page => {
  const form = page.locator('footer form:has(input[type=email])');
  const field = form.locator('input');
  const button = form.locator('button[type=submit]');
  const aligned = async () => {
    const [a, b] = await Promise.all([
      field.boundingBox(),
      button.boundingBox(),
    ]);
    assert(
      a.width > 120 && a.x >= 0 && b.x + b.width <= page.viewportSize().width,
    );
    assert(Math.abs(a.x + a.width - b.x) < 1, 'Gap between email and submit');
    assert(Math.abs(a.y - b.y) < 1 && Math.abs(a.height - b.height) < 1);
    assert(a.height >= 44);
  };
  await aligned();
  await field.fill('reader@example.invalid');
  await aligned();
  const focus = await field.evaluate(input => ({
    input: getComputedStyle(input).outlineStyle,
    group: getComputedStyle(input.parentElement).outlineWidth,
  }));
  assert.equal(
    focus.input,
    'none',
    'Only the group should have an outer focus outline',
  );
  assert(parseFloat(focus.group) >= 2);
  await page.keyboard.press('Tab');
  assert(await button.evaluate(el => el.matches(':focus-visible')));
  await aligned();
  await button.scrollIntoViewIfNeeded();
  assert(
    await button.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(rect.right - 8, rect.y + rect.height / 2),
      );
    }),
    'Subscription button obscured',
  );
  const url = '**/api/newsletter/subscribe';
  let respond;
  const pending = new Promise(resolve => {
    respond = resolve;
  });
  await page.route(
    url,
    async route => {
      await pending;
      await route.fulfill({ json: { success: false, message: 'Try again' } });
    },
    { times: 1 },
  );
  await page.keyboard.press('Enter');
  try {
    await form.locator('button:disabled').waitFor();
    await aligned();
  } finally {
    respond();
  }
  await form.getByText('Try again').waitFor();
  assert.equal(await field.inputValue(), 'reader@example.invalid');
  await aligned();
  await page.route(
    url,
    route => route.fulfill({ json: { success: true, message: 'Subscribed' } }),
    { times: 1 },
  );
  await button.click();
  await form.getByRole('status').filter({ hasText: 'Subscribed' }).waitFor();
  assert.equal(await field.inputValue(), '');
  await aligned();
};

// Use the authenticated account and admin fixtures, respectively.
exports.account = async page => {
  const main = page.locator('main');
  const all = main.getByRole('link', { name: /查看所有订单|View All Orders/i });
  await all.waitFor();
  assert((await all.boundingBox()).width <= 200, 'Oversized order action');
  assert.equal(await all.getAttribute('href'), '/account/orders');
  assert.equal(await main.locator('a button').count(), 0);
  for (const status of ['PENDING', 'SHIPPED', 'DELIVERED']) {
    const queue = main.locator(`a[href="/account/orders?status=${status}"]`);
    assert(await queue.isVisible(), `Missing ${status} queue`);
  }
  for (const path of ['addresses', 'wishlist', 'settings']) {
    assert(
      await main.locator(`a[href="/account/${path}"]`).first().isVisible(),
    );
  }
  assert(await main.evaluate(el => el.scrollWidth <= el.clientWidth));
};

exports.admin = async page => {
  const main = page.locator('main');
  for (const name of ['商品模块', '促销横幅', '品牌展示']) {
    const action = main.getByRole('button', { name, exact: true });
    await action.waitFor();
    const box = await action.boundingBox();
    assert(
      box.width <= 180 && box.x + box.width <= page.viewportSize().width,
      `Oversized ${name}: ${box.width}`,
    );
  }
  const trigger = main.getByRole('button', { name: '促销横幅', exact: true });
  await trigger.click();
  await checkOverlay(page, trigger);
};

exports.dashboard = async page => {
  const main = page.locator('main');
  const quick = main.getByRole('navigation', {
    name: /快速操作|Quick actions/,
  });
  await quick.waitFor();
  assert.equal(await quick.getByRole('link').count(), 4);
  assert(await quick.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert(
    await main.evaluate(el => el.scrollWidth <= el.clientWidth),
    'Dashboard overflow',
  );
};

exports.orders = page =>
  require('./list-filters.cjs')(page, /搜索订单号/, true);

exports.sheet = async page => {
  const trigger = page
    .locator('header')
    .getByRole('button', { name: /打开购物车|open cart/i });
  await trigger.click();
  const preferences = page.getByRole('dialog').getByRole('button', {
    name: /购物偏好|Shopping preferences/i,
  });
  await preferences.click();
  await checkOverlay(page, preferences);
  await checkOverlay(page, trigger);
};

async function checkOverlay(page, trigger) {
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const alpha = await page.locator('.bg-scrim').evaluateAll(overlays => {
    const context = document.createElement('canvas').getContext('2d');
    for (const overlay of overlays) {
      context.fillStyle = getComputedStyle(overlay).backgroundColor;
      context.fillRect(0, 0, 1, 1);
    }
    return context.getImageData(0, 0, 1, 1).data[3] / 255;
  });
  assert(alpha > 0 && alpha <= 0.32, `Backdrop opacity: ${alpha}`);
  const panel = await dialog.elementHandle();
  await page.keyboard.press('Escape');
  await panel.waitForElementState('hidden');
  await page.waitForFunction(
    el => document.activeElement === el,
    await trigger.elementHandle(),
  );
}

// Reuse the existing isolated admin-session fixture; never connect to a default database.
if (require.main === module) {
  const db = new URL(process.env.DATABASE_URL);
  assert.equal(db.hostname, '127.0.0.1');
  assert.equal(db.pathname, '/yoyo_layout_test');
  assert.equal(process.env.YOYO_LAYOUT_TEST, '1');
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  require('./admin-session.cjs')(
    prisma,
    'http://127.0.0.1:36742',
    async ({ a, email }) => {
      await prisma.marketConfig.upsert({
        where: { countryCode: 'US' },
        update: {},
        create: {
          countryCode: 'US',
          countryName: 'United States',
          taxRate: 0,
          dutyRate: 0,
          insuranceRate: 0,
          quoteTtlSeconds: 300,
          shippingZones: {
            create: { code: 'layout-us', name: 'US', baseFee: 0 },
          },
        },
      });
      const orderNumber = require('node:crypto').randomUUID();
      await prisma.order.create({
        data: {
          orderNumber,
          user: { connect: { email } },
          status: 'PENDING',
          subtotal: 20,
          totalAmount: 20,
        },
      });
      for (const [path, check] of [
        ['/products', exports.newsletter],
        ['/products', exports.sheet],
        ['/account', exports.account],
        ['/admin/home-config', exports.admin],
        ['/admin/dashboard', exports.dashboard],
        ['/admin/orders', exports.orders],
      ]) {
        const hydrated =
          path === '/products' && a.waitForResponse('**/api/footer-config');
        await a.goto(path, { waitUntil: 'domcontentloaded' });
        await hydrated;
        if (path === '/account') await a.getByText('#' + orderNumber).waitFor();
        for (const width of [1920, 1024, 768, 390, 320]) {
          await a.setViewportSize({ width, height: 960 });
          // Wait for the responsive sidebar padding and chart resize before measuring.
          await a.evaluate(async () => {
            const frame = () =>
              new Promise(resolve => requestAnimationFrame(resolve));
            await frame();
            await Promise.allSettled(
              document
                .getAnimations()
                .filter(animation => animation instanceof CSSTransition)
                .map(animation => animation.finished),
            );
            await frame();
          });
          await check(a);
        }
      }
    },
    '/products',
  )
    .finally(() => prisma.$disconnect())
    .catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
}
