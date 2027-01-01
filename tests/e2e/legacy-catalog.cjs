// Disposable local clone only. Hide the two generations of optional catalog columns.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const submitLogin = require('./submit-login.cjs');
const { chromium } = require('playwright');
const { createPrisma } = require('../../prisma/client.cjs');
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/yoyo_legacy_test');
assert.equal(process.env.YOYO_LEGACY_TEST, '1');
const db = createPrisma();
const baseURL = 'http://127.0.0.1:35056';

async function run() {
  assert.equal(await db.product.count(), 0);
  const product = await db.product.create({
    data: {
      name: 'Legacy Camera', sku: 'Camera', slug: 'camera', price: 25, status: 'PUBLISHED',
      category: { create: { name: 'Cameras', slug: 'cameras' } },
      variants: { create: { name: 'Black', price: 27, sku: 'BLACK-27',
        inventory: { create: { quantity: 5, reservedQuantity: 2 } } } },
    }, include: { variants: true },
  });
  const draft = await db.product.create({ data: {
    name: 'Not published', sku: 'draft', slug: 'draft', price: 5, categoryId: product.categoryId,
  } });
  await db.systemSettings.create({ data: { id: 'global', defaultLanguage: 'zh' } });
  await db.$executeRaw`ALTER TABLE search_prompt_configs RENAME TO hidden_prompts`;
  await db.$executeRaw`ALTER TABLE catalog_translations RENAME TO hidden_translations`;
  await db.$executeRaw`ALTER TABLE service_releases RENAME TO hidden_service_releases`;
  await db.$executeRaw`ALTER TABLE campaign_copy RENAME TO hidden_campaign_copy`;
  await db.$executeRaw`ALTER TABLE system_settings RENAME COLUMN "languageDirectory" TO hidden_languages`;
  await db.$executeRaw`ALTER TABLE system_settings RENAME COLUMN "defaultCountry" TO hidden_country`;
  await db.$executeRaw`ALTER TABLE product_variants RENAME COLUMN "imageId" TO hidden_image`;
  for (const field of ['hsCode', 'originCountry', 'netWeight', 'volumetricWeight', 'packageDimensions', 'materials', 'compliance']) {
    await db.$executeRawUnsafe(`ALTER TABLE products RENAME COLUMN "${field}" TO "hidden_${field}"`);
  }
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const ctx = await browser.newContext({ baseURL });
    await ctx.route('**/*', r => new URL(r.request().url()).origin === baseURL ? r.continue() : r.abort());
    const path = `/api/products/${product.id}`;
    const list = await ctx.request.get('/api/products?status=PUBLISHED&limit=1');
    const detail = await ctx.request.get(path);
    const live = await ctx.request.get(`${path}/realtime`);
    assert.deepEqual([list.status(), detail.status(), live.status()], [200, 200, 200]);
    const result = await list.json();
    assert.equal(result.pagination.total, 1);
    assert.equal(result.data[0].id, product.id);
    assert.equal((await detail.json()).data.variants[0].sku, 'BLACK-27');
    const option = (await live.json()).data.variants[0];
    assert.equal(option.imageId, null);
    assert.equal(option.availableQuantity, 3);
    assert.equal(option.price, 27);
    assert.equal((await ctx.request.get(`/api/products/${draft.id}`)).status(), 404);
    const preview = await ctx.request.post('/api/cart/sync', { data: { preview: true,
      items: [{ productId: product.id, variantId: option.id, quantity: 1 }] } });
    assert.equal(preview.status(), 200);
    assert.equal((await preview.json()).items[0].available, 3);
    const page = await ctx.newPage();
    ctx.setDefaultTimeout(10000);
    const service = await ctx.request.get('/api/footer-config');
    assert.equal(service.status(), 200);
    assert.equal((await service.json()).policies['en-US'].returns.length, 2);
    await page.goto('/');
    await page.waitForURL('**/zh-CN');
    await page.getByText(product.name, { exact: true }).first().waitFor();
    await page.goto('/products?search=BLACK-27');
    await page.getByText(product.name, { exact: true }).first().waitFor({ timeout: 10000 });
    await page.goto(`/products/${product.id}`);
    await page.getByRole('heading', { name: product.name }).first().waitFor({ timeout: 10000 });
    const email = `${randomUUID()}@example.invalid`, password = randomUUID();
    const registration = await ctx.request.post('/api/auth/register', {
      data: { email, password, name: 'Catalog Test' },
    });
    assert.equal(registration.status(), 201);
    await page.getByRole('button', { name: /^Login$|^登录$/ }).first().click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    await submitLogin(page, baseURL);
    assert.equal((await ctx.request.put('/api/admin/catalog-translations', {data:{}})).status(),403);
    const add = await ctx.request.post('/api/cart', { data: {
      productId: product.id, variantId: option.id, quantity: 1,
    } });
    assert.equal(add.status(), 200);
    const cart = await (await ctx.request.get('/api/cart')).json();
    assert.equal(cart.data.items[0].price, 27);
    const itemPath = `/api/cart/${cart.data.items[0].id}`;
    const update = quantity => ctx.request.put(itemPath, { data: { quantity } });
    assert.equal((await update(4)).status(), 400);
    assert.equal((await (await update(2)).json()).data.lineTotal, 54);
    const wish = productId => ctx.request.post('/api/wishlist', { data: { productId } });
    assert.equal((await wish(product.id)).status(), 200);
    assert.equal((await wish(draft.id)).status(), 404);
    const saved = await (await ctx.request.get('/api/wishlist')).json();
    assert.deepEqual(saved.data.map(line => line.product.id), [product.id]);
    // Simulate the two earlier deployment states without touching any shared database.
    const estimate = () => ctx.request.get('/api/orders/estimate');
    const addresses = async () => (await ctx.request.get('/api/user/addresses')).json();
    await db.marketConfig.create({ data: {
      countryName: 'Test', countryCode: 'US', currency: 'USD', dutyRate: 0, taxRate: 0,
      quoteTtlSeconds: 90, shippingZones: { create: { code: 'local', name: 'Local', baseFee: 0 } },
    } });
    assert.deepEqual((await (await estimate()).json()).destinations, []);
    assert.deepEqual((await addresses()).destinations, []);
    for (const data of [{ insuranceRate: 0, quoteTtlSeconds: 0 }, { quoteTtlSeconds: 90, currency: 'XXX' }]) {
      await db.marketConfig.update({ where: { countryCode: 'US' }, data });
      assert.deepEqual((await (await estimate()).json()).destinations, []);
    }
    await db.marketConfig.update({ where: { countryCode: 'US' }, data: { currency: 'USD' } });
    assert.equal((await (await estimate()).json()).destinations[0].countryCode, 'US');
    await db.shippingZone.update({ where: { code: 'local' }, data: { baseFee: null } });
    assert.deepEqual((await addresses()).destinations, []);
    const coupon = () => ctx.request.post('/api/coupons/validate', { data: { code: 'NO_SUCH_COUPON' } });
    assert.equal((await coupon()).status(), 400);
    await db.$executeRaw`ALTER TABLE coupon_redemptions RENAME TO hidden_redemptions`;
    await db.$executeRaw`ALTER TABLE market_configs RENAME TO hidden_markets`;
    await db.$executeRaw`ALTER TABLE cart_merges RENAME TO hidden_receipts`;
    const items = [{ productId: product.id, variantId: option.id, quantity: 2 }];
    const order = { items, paymentMethod: 'CREDIT_CARD', shippingAddress: {
      firstName: 'Test', lastName: 'Customer', addressLine1: 'Street', city: 'Test',
      country: 'US', state: 'CA', postalCode: '90000', phone: '2025550100', email,
    } };
    const responses = [await estimate(), await coupon(),
      await ctx.request.post('/api/orders/estimate', { data: { items, country: 'US' } }),
      await ctx.request.post('/api/orders', { data: order }),
      await ctx.request.post('/api/cart/sync', { data: { items, batchId: randomUUID() } }),
    ];
    assert.deepEqual(responses.map(r => r.status()), [503, 503, 503, 503, 503]);
    for (const response of responses) assert.equal((await response.json()).error, 'CHECKOUT_PAUSED');
    const book = await addresses();
    assert.ok(book.success && book.checkoutPaused && Array.isArray(book.data));
    assert.equal(await db.order.count(), 0);
    assert.equal((await db.cartItem.findFirstOrThrow()).quantity, 2);
    assert.equal((await db.inventory.findFirstOrThrow()).reservedQuantity, 2);
    await page.goto('/cart');
    await page.getByText('配送服务暂不可用，购物车已保留。').waitFor();
    const retry = page.waitForResponse(r => r.url().endsWith('/api/orders/estimate') && r.status() === 503);
    await page.getByRole('button', { name: '重新查询', exact: true }).click();
    await retry;
    await page.goto('/checkout');
    await page.getByText('配送服务暂不可用，购物车已保留。').waitFor();
    assert.ok(await page.getByRole('button', { name: '核对费用' }).isDisabled());
    await db.$executeRaw`ALTER TABLE hidden_redemptions RENAME TO coupon_redemptions`;
    await db.$executeRaw`ALTER TABLE hidden_markets RENAME TO market_configs`;
    await db.$executeRaw`ALTER TABLE hidden_receipts RENAME TO cart_merges`;
    await db.shippingZone.update({ where: { code: 'local' }, data: { baseFee: 0 } });
    await page.getByRole('button', { name: '重新加载地址和配送范围' }).click();
    await page.locator('#country').waitFor();
    assert.equal(await page.locator('#country option[value="US"]').count(), 1);
    await db.product.updateMany({ where: { id: product.id }, data: { status: 'ARCHIVED' } });
    assert.deepEqual((await (await ctx.request.get('/api/wishlist')).json()).data, []);
    await db.user.update({ where: { email }, data: { role: 'ADMIN' } });
    const admin = await browser.newContext({ baseURL });
    await admin.route('**/*', r => new URL(r.request().url()).origin === baseURL ? r.continue() : r.abort());
    const editor = await admin.newPage();
    await editor.goto('/zh-CN');
    await editor.getByRole('button', { name: /^登录$/ }).first().click();
    await editor.locator('#login-email').fill(email);
    await editor.locator('#login-password').fill(password);
    await submitLogin(editor, baseURL);
    const settings = await admin.request.get('/api/admin/settings');
    assert.equal(settings.status(), 200);
    const snapshot = await settings.json();
    assert.equal(snapshot.readOnly, true);
    assert.equal(snapshot.data.defaultLanguage, 'zh');
    assert.equal((await admin.request.put('/api/admin/settings', { data: { defaultLanguage: 'en-US' } })).status(), 503);
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
