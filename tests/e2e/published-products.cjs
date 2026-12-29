// Run only with an empty, disposable local database and an isolated next start.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');

const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/yoyo_visibility_test');
assert.equal(process.env.YOYO_VISIBILITY_TEST, '1');
const prisma = new PrismaClient();
const baseURL = 'http://127.0.0.1:35055';
const list = '/api/products';
const management = `${list}?limit=100&scope=admin`;

async function run() {
  assert.equal(await prisma.product.count(), 0);
  const category = await prisma.category.create({ data: { name: 'Test', slug: 'test' } });
  const products = [];
  for (const status of ['PUBLISHED', 'DRAFT', 'ARCHIVED']) {
    products.push(await prisma.product.create({ data: {
      status, categoryId: category.id, sku: status, slug: status.toLowerCase(),
      name: `Visibility-${status}`, price: 12, inventory: { create: { quantity: 2 } },
    } }));
  }
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const role of [null, 'CUSTOMER', 'ADMIN', 'SUPER_ADMIN']) {
      const ctx = await browser.newContext({ baseURL });
      ctx.setDefaultTimeout(10000);
      await ctx.route('**/*', route => new URL(route.request().url()).origin === baseURL
        ? route.continue() : route.abort());
      const page = await ctx.newPage();
      const get = path => ctx.request.get(path, { maxRedirects: 0 });
      if (role) {
        const email = `${randomUUID()}@example.invalid`, password = randomUUID();
        const registration = await ctx.request.post('/api/auth/register', {
          data: { email, password, name: 'Visibility Test' },
        });
        assert.equal(registration.status(), 201);
        if (role !== 'CUSTOMER') await prisma.user.update({ where: { email }, data: { role } });
        await page.goto(`/products/${products[0].id}`);
        await page.getByRole('button', { name: /^Login$|^登录$/ }).first().click();
        await page.locator('#login-email').fill(email);
        await page.locator('#login-password').fill(password);
        const signedIn = page.waitForResponse(r => r.url() === baseURL + '/api/cart' && r.ok());
        await page.locator('form:has(#login-email) button[type=submit]').click();
        await signedIn;
        assert.equal((await (await get('/api/auth/session')).json()).user.role, role);
      }
      const visible = await (await get(list)).json();
      assert.equal(visible.pagination.total, 1);
      assert.deepEqual(visible.data.map(x => x.id), [products[0].id]);
      const admin = await get(management);
      if (!role || role === 'CUSTOMER') {
        assert.equal(admin.status(), role ? 403 : 401);
      } else {
        assert.equal(admin.status(), 200);
        assert.match(admin.headers()['cache-control'], /no-store/);
        assert.equal((await admin.json()).pagination.total, 3);
        const drafts = await (await get(management + '&status=DRAFT')).json();
        assert.deepEqual(drafts.data.map(x => x.id), [products[1].id]);
        await page.goto('/admin/products');
        await page.getByText(products[1].name, { exact: true }).first().waitFor();
      }
      if (!role) {
        await page.goto('/products');
        await page.getByText(products[0].name, { exact: true }).first().waitFor();
        for (const product of products) {
          const published = product.status === 'PUBLISHED';
          const filtered = await (await get(`${list}?status=${product.status}`)).json();
          assert.equal(filtered.pagination.total, published ? 1 : 0);
          for (const suffix of ['', '/realtime']) {
            const response = await get(`${list}/${product.id}${suffix}`);
            assert.equal(response.status(), published ? 200 : 404);
          }
          await page.goto(`/products/${product.id}`);
          if (published) await page.getByRole('heading', { name: product.name }).first().waitFor();
          else assert.equal(await page.getByText(product.name, { exact: true }).count(), 0);
        }
      }
      console.log('PASS product reads', role ?? 'anonymous');
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
