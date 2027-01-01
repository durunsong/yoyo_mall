// Run against a disposable yoyo_home_test DB. Start Next with Prisma socket_timeout=2.
const { chromium } = require('playwright');
const submitLogin = require('./submit-login.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.match(db.pathname, /^\/yoyo_home_test(?:_\d+)?$/);
assert.equal(process.env.YOYO_HOME_TEST, '1');
const prisma = createPrisma();
const base = 'http://127.0.0.1:35008';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const labels = ['Home test A', 'Home test B', 'Home test C', 'Home test D'];
const texts = ['First collection', 'Second collection 新系列'];
const button = (scope, name) =>
  scope.getByRole('button', { name, exact: true });
async function seed() {
  const ids = [];
  for (const [i, name] of labels.entries()) {
    const slug = 'home-test-category-' + (i % 3);
    const sku = 'home-test-' + i;
    const product = await prisma.product.upsert({
      where: { sku },
      update: { status: 'PUBLISHED' },
      create: {
        name,
        sku,
        slug: sku,
        price: 120 + i,
        comparePrice: i === 0 ? 240 : null,
        status: 'PUBLISHED',
        category: {
          connectOrCreate: { where: { slug }, create: { slug, name: slug } },
        },
        inventory: { create: { quantity: 3, reservedQuantity: 1 } },
        images: { create: { url: '/home-test-product.png' } },
      },
    });
    ids.push(product.id);
  }
  return ids;
}
async function login(page, context) {
  const email = `${randomUUID()}@example.invalid`;
  const password = randomUUID();
  assert.equal(
    (
      await context.request.post('/api/auth/register', {
        data: { email, name: 'Home test', password },
      })
    ).status(),
    201,
  );
  await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  await page.goto('/en-US');
  await page
    .getByRole('button', { name: /^Login$|^登录$/ })
    .first()
    .click();
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await submitLogin(page, base);
}
async function checkBadge(page, id, count) {
  const badge = page.locator(`#${id}:visible`);
  await badge.waitFor();
  assert.equal(await badge.getAttribute('aria-label'), String(count));
  assert.equal(await badge.innerText(), count > 99 ? '99+' : String(count));
  // Wait for layout after the admin route's stylesheet and fonts have loaded.
  await badge.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  const [right, bottom] = await badge.evaluate(node => {
    const icon = node.parentElement
      .querySelector('svg')
      .getBoundingClientRect();
    const box = node.getBoundingClientRect();
    return [box.right - icon.right, box.bottom - icon.top];
  });
  assert.ok(right >= 9 && right <= 14, `${id}: horizontal offset ${right}`);
  assert.ok(bottom >= 1 && bottom <= 6, `${id}: vertical overlap ${bottom}`);
}

async function checkHeader(admin) {
  const page = await admin.newPage();
  let count = 4;
  await page.route('**/api/wishlist', r =>
    r.fulfill({
      json: {
        success: true,
        data: [
          { id: 'one', product: { id: 'sample', name: 'Test', price: 120 } },
        ],
      },
    }),
  );
  await page.route('**/api/cart', r =>
    r.fulfill({
      json: {
        success: true,
        data: {
          items: [
            {
              id: 'line',
              productId: 'test',
              quantity: count,
              price: 120,
              currency: 'USD',
              product: { name: 'Test' },
            },
          ],
        },
      },
    }),
  );
  await page.route('**/api/user/notifications', r =>
    r.fulfill({
      json: {
        success: true,
        data: [],
        unreadCount: 2,
      },
    }),
  );
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/en-US');
    await checkBadge(page, 'header-cart-count', count);
    await checkBadge(page, 'header-notifications-count', 2);
    if (width > 768) await checkBadge(page, 'toolbar-cart-count', count);
    await checkBadge(
      page,
      width > 768 ? 'toolbar-wishlist-count' : 'header-wishlist-count',
      1,
    );
    assert.ok(
      await page
        .locator('header:visible')
        .first()
        .evaluate(el => el.scrollWidth <= el.clientWidth),
    );
    if (process.env.YOYO_UI_PREVIEW) {
      await page
        .locator('header')
        .first()
        .screenshot({ path: `${process.env.YOYO_UI_PREVIEW}-${width}.png` });
    }
    await page
      .locator('button[aria-describedby="header-notifications-count"]:visible')
      .click();
    const panel = page.locator(
      '[data-radix-popper-content-wrapper] [role="dialog"]:visible',
    );
    await panel.waitFor();
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    count = 123;
  }
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  let image,
    broken = false;
  async function context() {
    const ctx = await browser.newContext({ baseURL: base, locale: 'en-US' });
    ctx.setDefaultTimeout(9000);
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.origin !== base || u.pathname.startsWith('/_next/image'))
        return r.abort();
      if (u.pathname === '/api/upload')
        return r.fulfill({ json: { success: true, url: image } });
      if (u.pathname.startsWith('/home-test-'))
        return broken
          ? r.abort()
          : r.fulfill({ contentType: 'image/png', body: png });
      return r.continue();
    });
    return ctx;
  }
  try {
    const ids = await seed();
    const admin = await context();
    const a = await admin.newPage();
    const page = await (await context()).newPage();
    await login(a, admin);
    await checkHeader(admin);
    await a.route('**/api/admin/notifications', r =>
      r.fulfill({
        json: {
          success: true,
          notifications: Array.from({ length: 12 }, (_, id) => ({
            id,
            read: false,
          })),
        },
      }),
    );
    const save = async (name, method, path) => {
      const saved = a.waitForResponse(
        r =>
          new URL(r.url()).pathname === '/api/admin/' + path &&
          r.request().method() === method,
      );
      await button(a, name).click();
      assert.equal((await saved).status(), 200);
    };
    const existing = await prisma.homeBanner.findFirst({
      where: { altText: { in: texts } },
    });
    if (existing)
      await prisma.homeBanner.update({
        where: { id: existing.id },
        data: { isActive: true },
      });
    for (const [i, title] of texts.entries()) {
      await a.goto('/admin/home-config/banners');
      await checkBadge(a, 'admin-notifications-count', 12);
      assert.equal(
        await a
          .locator(
            'nav [aria-current="page"][href="/admin/home-config/banners"]:visible',
          )
          .count(),
        1,
      );
      const edit = Boolean(existing || i);
      await button(a, edit ? '编辑' : '添加轮播图').click();
      image = `/home-test-${i}.png`;
      await a
        .locator('#image')
        .setInputFiles({ name: 'one.png', mimeType: 'image/png', buffer: png });
      await a.getByText('图片上传成功').first().waitFor();
      const href = '/products/' + ids[i];
      await a.locator('#altText').fill(title);
      await a.locator('#linkUrl').fill(href);
      await save(
        edit ? '保存修改' : '创建',
        edit ? 'PATCH' : 'POST',
        'home-banners',
      );
      await a.goto('/admin/home-config');
      await button(a, '商品模块').click({ trial: true });
      const update = (await button(a, '编辑商品模块').count()) > 0;
      if (update) await button(a, '编辑商品模块').click();
      else await button(a, '商品模块').click();
      const dialog = a.getByRole('dialog');
      for (const field of ['#home-product-ids', '[role="combobox"]']) {
        const style = await dialog
          .locator(field)
          .first()
          .evaluate(el => {
            const css = getComputedStyle(el);
            return [
              css.borderTopWidth,
              css.borderTopColor,
              css.backgroundColor,
              css.boxShadow,
            ];
          });
        assert.equal(style[0], '1px');
        assert.notEqual(style[1], style[2]);
        assert.notEqual(style[3], 'none');
      }
      await dialog
        .locator('#home-product-ids')
        .fill([ids[i], ids[3], ids[i]].join(','));
      await button(dialog, '保存配置').click();
      await dialog.waitFor({ state: 'hidden' });
      await save('保存配置', update ? 'PUT' : 'POST', 'home-config');
      for (const locale of ['en-US', 'zh-CN']) {
        const t = require(`../../public/locales/${locale}/home.json`);
        for (const width of [1280, 320, 390, 430]) {
          await page.setViewportSize({ width, height: 844 });
          await page.goto('/' + locale);
          assert.equal(await page.locator('h1:visible').innerText(), title);
          assert.equal(
            await page
              .locator(`img[alt="${title}"]:visible`)
              .evaluate(e => e.naturalWidth),
            1,
          );
          const cta = page.getByRole('link', { name: t.explore, exact: true });
          assert.equal(await cta.getAttribute('href'), `/${locale}/products/home-test-${i}`);
          await cta.focus();
          await page.keyboard.press('Tab');
          await page.keyboard.press('Shift+Tab');
          assert.ok(await cta.evaluate(e => document.activeElement === e));
          const featured = page.getByRole('region', { name: t.curated });
          assert.deepEqual(
            await featured
              .locator('a')
              .allTextContents()
              .then(xs => xs.filter(x => labels.includes(x))),
            [labels[i], labels[3]],
          );
          for (const label of labels)
            assert.equal(
              await page
                .getByText(label, { exact: true })
                .filter({ visible: true })
                .count(),
              1,
            );
          assert.equal(
            await page
              .getByRole('navigation', { name: t.selectedCategories })
              .getByRole('link')
              .count(),
            3,
          );
          const price = featured.getByText(`$${120 + i}.00`, { exact: true });
          assert.ok(
            await price.evaluate(
              e => e.getBoundingClientRect().bottom + scrollY < 2 * innerHeight,
            ),
          );
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          assert.ok(
            await page
              .locator('section span.tabular-nums:visible')
              .evaluateAll(xs =>
                xs.every(
                  e =>
                    e.parentElement.scrollWidth <= e.parentElement.clientWidth,
                ),
              ),
            `prices clipped at ${width}`,
          );
          assert.doesNotMatch(
            await page
              .locator('section')
              .allInnerTexts()
              .then(xs => xs.join(' ')),
            /72h|72小时|Flash Deals|畅销榜/,
          );
          if (width === 390) {
            await featured.getByText(labels[i], { exact: true }).click();
            await page.waitForURL(base + `/${locale}/products/home-test-${i}`);
            await page
              .getByRole('main')
              .getByRole('heading', { name: labels[i] })
              .first()
              .waitFor();
            await page.goto('/' + locale);
            const recent = page.getByRole('region', { name: t.recentlyViewed });
            await recent.getByText(labels[i], { exact: true }).waitFor();
            await recent.getByRole('button', { name: t.clearRecent }).click();
            await recent.waitFor({ state: 'hidden' });
          }
        }
        console.log('published', i, locale, 'desktop + 320/390/430');
      }
    }
    broken = true;
    await page.goto('/en-US');
    await page
      .getByRole('main')
      .getByText('Image unavailable', { exact: true })
      .waitFor();
    await page
      .getByRole('main')
      .getByText(labels[1], { exact: true })
      .scrollIntoViewIfNeeded();
    await page
      .getByRole('main')
      .getByText('Product Image', { exact: true })
      .first()
      .waitFor();
    broken = false;
    await a.goto('/admin/home-config/banners');
    await a.getByRole('switch', { name: `启用 ${texts[1]}` }).click();
    await save('保存顺序', 'PUT', 'home-banners');
    await page.goto('/zh-CN');
    assert.equal(await page.locator('h1:visible').innerText(), labels[1]);
    await prisma.product.updateMany({
      where: { id: { in: ids } },
      data: { status: 'DRAFT' },
    });
    await page.reload();
    await page.getByRole('main').getByText('目前暂无可售商品。').waitFor();
    assert.equal(
      await page
        .getByRole('link', { name: '去看看', exact: true })
        .getAttribute('href'),
      '/zh-CN/products',
    );
    await seed();
    await prisma.$transaction(
      async tx => {
        await tx.$executeRaw`LOCK TABLE products IN ACCESS EXCLUSIVE MODE`;
        await page.goto('/en-US', {
          waitUntil: 'domcontentloaded',
          timeout: 8000,
        });
        await page
          .getByRole('main')
          .getByText('The catalog could not be loaded.')
          .waitFor();
      },
      { timeout: 20000 },
    );
    await button(page, 'Try again').click();
    await page.locator('h1:visible').filter({ hasText: labels[1] }).waitFor();
    console.log(
      'broken image, unpublished banner, empty catalog, read timeout, retry OK',
    );
    await require('./campaign-copy.cjs')(prisma, a, page, ids);
    await require('./home-features.cjs')(prisma, a, page, ids);
    await require('./home-releases.cjs')(prisma, a, page, ids);
    await require('./translation-coverage.cjs')(prisma, a, page);
    await require('./translation-review.cjs')(prisma, a, page);
    await require('./merchandising.cjs')(prisma, a, page, ids);
  } finally {
    await browser.close();
    await prisma.$disconnect();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
