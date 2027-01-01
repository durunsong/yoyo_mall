const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

async function seed(prisma) {
  const key = randomUUID();
  const product = await prisma.product.create({
    data: {
      name: 'A',
      price: 50,
      weight: 0.1,
      sku: key,
      slug: key,
      status: 'PUBLISHED',
      category: { create: { name: key, slug: key } },
      inventory: { create: { quantity: 6, reservedQuantity: 1 } },
    },
  });
  return product.id;
}

module.exports = async function adminSession(prisma, base, run) {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const ctx = await b.newContext({ baseURL: base, locale: 'en-US' });
    ctx.setDefaultTimeout(8000);
    const localOnly = r => {
      const u = new URL(r.request().url());
      return u.origin === base && !u.pathname.startsWith('/_next/image')
        ? r.continue()
        : r.abort();
    };
    await ctx.route('**/*', localOnly);
    const id = await seed(prisma);
    const a = await ctx.newPage();
    const product = '/products/' + id;
    async function login(page, context, admin = false) {
      const email = `${randomUUID()}@example.invalid`;
      const password = randomUUID();
      const registration = await context.request.post('/api/auth/register', {
        data: { email, name: 'Shipping Test', password },
      });
      assert.equal(registration.status(), 201);
      if (admin)
        await prisma.user.update({
          where: { email },
          data: { role: admin === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN' },
        });
      // The session is server-rendered. The product refresh starts after hydration.
      await Promise.all([
        page.waitForResponse(
          r => r.url() === `${base}/api/products/${id}/realtime` && r.ok(),
        ),
        page.goto(product, { waitUntil: 'domcontentloaded' }),
      ]);
      await page
        .getByRole('button', { name: /^Login$|^登录$/ })
        .first()
        .click();
      await page.locator('#login-email').fill(email);
      await page.locator('#login-password').fill(password);
      const reload = page.waitForEvent(
        'framenavigated',
        frame => frame === page.mainFrame(),
      );
      const loaded = page.waitForResponse(
        r => r.url() === base + '/api/cart' && r.status() === 200,
      );
      await page.locator('form:has(#login-email) button[type=submit]').click();
      await Promise.all([loaded, reload]);
      await page.waitForLoadState('domcontentloaded');
      return email;
    }
    const email = await login(a, ctx, true);
    await run({ email, a, id, ctx, login, localOnly });
  } finally {
    await b.close();
  }
};
