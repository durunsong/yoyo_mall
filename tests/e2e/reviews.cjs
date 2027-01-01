// Local production build on :35015; only the isolated review database.
const { chromium } = require('playwright');
const submitLogin = require('./submit-login.cjs');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_reviews_test');
assert.equal(process.env.YOYO_REVIEWS_TEST, '1');
const prisma = createPrisma();
const base = 'http://127.0.0.1:35015';
async function toggle(enabled) {
  const productDetailConfig = { reviews: { enabled } };
  await prisma.systemSettings.upsert({
    where: { id: 'global' },
    update: { productDetailConfig },
    create: { productDetailConfig },
  });
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const seed = randomUUID();
    const make = async () => {
      const key = randomUUID();
      return prisma.product.create({
        data: {
          name: 'Review ' + key.slice(0, 8),
          slug: key,
          sku: key,
          status: 'PUBLISHED',
          category: { create: { name: seed, slug: key } },
          price: 10,
          inventory: { create: { quantity: 10 } },
        },
      });
    };
    const sample = await make();
    for (let i = 0; i < 27; i++)
      await prisma.review.create({
        data: {
          product: { connect: { id: sample.id } },
          user: { create: { email: randomUUID() + '@example.invalid' } },
          images: [],
          rating: i < 20 ? 5 : 1,
          isPublished: i < 25,
          content: i < 25 ? 'public' : 'private-' + seed,
        },
      });
    for (const zh of [false, true]) {
      await toggle(true);
      const item = await make();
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
      await prisma.order.create({
        data: {
          orderNumber: randomUUID(),
          userId: user.id,
          status: 'DELIVERED',
          subtotal: 20,
          totalAmount: 20,
          items: {
            create: [sample, item].map(p => ({
              quantity: 1,
              unitPrice: 10,
              totalPrice: 10,
              productId: p.id,
              productSnapshot: { name: p.name },
            })),
          },
        },
      });
      await go('/en-US');
      await page
        .getByRole('button', { name: 'Login', exact: true })
        .first()
        .click();
      await page.fill('#login-email', email);
      await page.fill('#login-password', password);
      await submitLogin(page, base);
      if (zh) {
        await page.setViewportSize({ width: 390, height: 844 });
        await go('/zh-CN');
      }
      await go('/account/orders');
      const link = page.locator(
        `a[href="/products/${item.id}?tab=reviews#reviews"]`,
      );
      await link.press('Enter');
      const name = zh ? '发表评价' : 'Write a review';
      const button = page.getByRole('button', { name, exact: true });
      await button.press('Enter');
      await page.locator('#review-content').fill(seed);
      const dialog = page.getByRole('dialog');
      const submit = dialog.getByRole('button', { name, exact: true });
      await dialog
        .getByRole('button', { name: zh ? '4 星' : '4 ★' })
        .press('Enter');
      const api = `/api/products/${item.id}/reviews`;
      await page.route(
        '**' + api,
        async r => {
          assert.equal((await r.fetch()).status(), 200);
          await r.abort();
        },
        { times: 1 },
      );
      await submit.press('Enter');
      await page
        .getByText(zh ? /发表失败/ : /Could not submit/)
        .first()
        .waitFor();
      assert.equal(await page.inputValue('#review-content'), seed);
      await submit.press('Enter');
      await page.locator('#reviews').getByText(seed).waitFor();
      await page
        .locator('#reviews')
        .getByText(zh ? '已购买' : 'Verified purchase')
        .waitFor();
      await page.reload();
      await page.locator('#reviews').getByText(seed).waitFor();
      assert.equal(
        await prisma.review.count({ where: { productId: item.id, rating: 4 } }),
        1,
      );
      await go('/products?search=' + sample.sku);
      const score = page.locator('main').getByText('4.2', { exact: true });
      await score.waitFor();
      await score.locator('..').getByText('(25)', { exact: true }).waitFor();
      await page
        .locator(`main a[href="/${zh ? 'zh-CN' : 'en-US'}/products/${sample.slug}"]`)
        .first()
        .press('Enter');
      await page.waitForURL(base + (zh ? '/zh-CN' : '/en-US') + '/products/' + sample.slug);
      await page
        .getByRole('main')
        .getByText(/4\.2 \/ 5（25/)
        .waitFor();
      await page.getByRole('tab', { name: /25/ }).press('Enter');
      const reviews = page.locator('#reviews');
      await reviews.getByText('4.2', { exact: true }).waitFor();
      await reviews
        .getByRole('button', { name: zh ? '下一页' : 'Next page' })
        .press('Enter');
      await reviews.getByText(zh ? /第 2 .* 3 页/ : /Page 2 of 3/).waitFor();
      const filtered = page.waitForResponse(r => r.url().includes('rating=1'));
      await reviews.getByRole('combobox').first().press('Enter');
      await page
        .getByRole('option', { name: zh ? '1 星' : '1 ★', exact: true })
        .press('Enter');
      await filtered;
      await reviews.getByText('public', { exact: true }).nth(4).waitFor();
      assert.equal(
        await reviews.getByText('public', { exact: true }).count(),
        5,
      );
      assert.ok(!(await page.content()).includes('private-' + seed));
      await toggle(false);
      await go('/account/orders');
      await page.getByText(item.name).first().waitFor();
      assert.equal(await link.count(), 0);
      await go('/products/' + item.id + '?tab=reviews');
      assert.equal(await button.count(), 0);
      assert.equal(
        (await ctx.request.post(api, { data: { rating: 4 } })).status(),
        403,
      );
      console.log(
        zh ? 'zh-CN' : 'en-US',
        'delivered order line → first rating, lost response + retry, visible after reload, 25/27 public filter + disabled OK',
      );
      await ctx.close();
    }
  } finally {
    await toggle(true);
    await browser.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
