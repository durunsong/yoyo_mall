const assert = require('node:assert/strict');
const login = require('./admin-session.cjs');
module.exports = async (db, base, browser) =>
  login(db, base, async ({ a, ctx, email, localOnly }) => {
    const buyer = await db.user.findUniqueOrThrow({ where: { email } });
    const guest = await browser.newContext({ baseURL: base, locale: 'en-US' });
    guest.setDefaultTimeout(9000);
    await guest.route('**/*', localOnly);
    const page = await guest.newPage();
    const country = async c =>
      guest.addCookies([{ name: 'shopping', value: c + '.USD', url: base }]);
    await country('US');
    await ctx.addCookies([
      { name: 'shopping-' + buyer.id, value: 'US.USD', url: base },
    ]);
    await db.marketConfig.create({
      data: {
        countryCode: 'GB',
        countryName: 'GB',
        currency: 'USD',
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 60,
        shippingZones: { create: { name: 'GB', code: 'uk-skus', baseFee: 0 } },
      },
    });
    await db.category.create({
      data: { name: 'Fixtures', slug: 'ops-category' },
    });
    const button = (root, name) =>
      root.getByRole('button', { name, exact: true });
    const form = a.getByRole('dialog');
    const group = i =>
      form.getByRole('group', { name: '规格 ' + i, exact: true });
    const submit = async (name, expected) => {
      const done = a.waitForResponse(
        r =>
          r.url().includes('/api/products') &&
          ['POST', 'PATCH'].includes(r.request().method()),
      );
      await button(form, name).press('Enter');
      const res = await done;
      assert.equal(res.status(), expected, await res.text());
      return res.json();
    };
    const name = 'Seasonal scarf';
    const sku = 'Timed-Scarf';
    await a.goto('/admin/products');
    await require('./list-filters.cjs')(a, /搜索商品名称/);
    await button(a, '添加商品').press('Enter');
    await form.locator('#add-name').fill(name);
    await form.locator('#add-sku').fill(sku);
    await form.locator('#add-price').fill('35');
    await form.locator('#add-category').click();
    await a.getByRole('option', { name: 'Fixtures' }).click();
    await form.getByLabel('品牌').fill('North');
    await form.getByLabel('重量').fill('0.4');
    await form.getByLabel('页面标题').fill('Scarf SEO');
    await form.getByLabel('可售市场').fill('US');
    const images = [
      'https://example.invalid/red.png',
      'https://example.invalid/blue.png',
    ];
    await a.route('**/api/upload', r =>
      r.fulfill({
        json: {
          success: true,
          urls: [
            r.request().postDataBuffer().includes(Buffer.from('red.png'))
              ? images[0]
              : images[1],
          ],
        },
      }),
    );
    await form
      .locator('input[type=file]')
      .setInputFiles(
        ['red', 'blue'].map(c => ({
          name: c + '.png',
          mimeType: 'image/png',
          buffer: Buffer.from('image'),
        })),
      );
    for (const [i, color] of ['Coral', 'Azure'].entries()) {
      await button(form, '添加规格').press('Enter');
      const row = group(i + 1);
      await row.getByLabel('规格名称').fill(color);
      await row.getByLabel('规格 SKU').fill(sku + '-1');
      await row.getByLabel('规格价格').fill(String(31 + i));
      await row.getByLabel('规格图片').selectOption(images[i]);
      await row.getByLabel('库存总量').fill(String(3 + i));
      await row.getByLabel('预警阈值').fill('2');
      await button(row, '添加属性').press('Enter');
      await row.getByLabel('属性名').fill('Color');
      await row.getByLabel('属性值').fill(color);
    }
    await submit('添加商品', 400);
    await group(2)
      .getByLabel('规格 SKU')
      .fill(sku + '-2');
    await group(1).getByLabel('属性值').fill('');
    await submit('添加商品', 400);
    await group(1).getByLabel('属性值').fill('Coral');
    assert.equal(await form.getByLabel('页面标题').inputValue(), 'Scarf SEO');
    const when = Date.now() + 6000;
    const local = await a.evaluate(
      t =>
        new Date(t - new Date(t).getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 19),
      when,
    );
    await form.getByLabel('上架时间').fill(local);
    await form.locator('#add-status').click();
    await a.getByRole('option', { name: '已发布', exact: true }).click();
    const { data: product } = await submit('添加商品', 201);
    const id = product.id;
    const detail = '/products/' + id;
    assert.equal(product.allowOutOfStock, false);
    assert.equal(product.brand, 'North');
    const browse = () => guest.request.get('/api' + detail);
    assert.equal((await browse()).status(), 404);
    const list = async () =>
      (await (await guest.request.get('/api/products?search=' + sku)).json())
        .data;
    assert.equal((await list()).length, 0);
    await a
      .getByRole('row')
      .filter({ hasText: sku })
      .getByText('USD 35.00')
      .waitFor();
    await page.waitForTimeout(Math.max(0, when - Date.now()));
    assert.equal((await list()).length, 1);
    await country('GB');
    assert.equal((await browse()).status(), 404);
    await country('US');
    const options = await db.productVariant.findMany({
      where: { productId: id },
      orderBy: { sortOrder: 'asc' },
    });
    const line = { productId: id, variantId: options[0].id, quantity: 1 };
    await page.goto(detail);
    for (const [i, v] of options.entries()) {
      await page
        .getByRole('button', { name: new RegExp(v.name) })
        .first()
        .press('Enter');
      await page.getByText(new RegExp(v.sku)).first().waitFor();
      await page
        .getByRole('button', { name: `View image ${i + 1}`, pressed: true })
        .first()
        .waitFor();
      await page
        .getByText('$' + (31 + i) + '.00', { exact: true })
        .first()
        .waitFor();
    }
    const live = await (
      await guest.request.get('/api' + detail + '/realtime')
    ).json();
    assert.deepEqual(
      live.data.variants.map(v => [v.price, v.availableQuantity]),
      [
        [31, 3],
        [32, 4],
      ],
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/zh-CN');
    await page.goto(detail);
    await page.getByRole('button', { name: /Azure/ }).first().click();
    await page
      .getByText(/Timed-Scarf-2/)
      .first()
      .waitFor();
    assert.ok(
      [401, 403].includes(
        (
          await guest.request.patch('/api' + detail, {
            data: { status: 'DRAFT' },
          })
        ).status(),
      ),
    );
    const order = async () => {
      await ctx.request.delete('/api/cart');
      const add = await ctx.request.post('/api/cart', { data: line });
      assert.equal(add.status(), 200, await add.text());
      const data = {
        items: [line],
        currency: 'USD',
        shippingAddress: {
          firstName: 'Local',
          lastName: 'Test',
          addressLine1: 'Test Street',
          email,
          country: 'US',
          state: 'CA',
          city: 'Test',
          postalCode: '90210',
          phone: '2025550100',
        },
        paymentMethod: 'CREDIT_CARD',
      };
      const post = body => ctx.request.post('/api/orders', { data: body });
      const quote = await post(data);
      assert.equal(quote.status(), 409, await quote.text());
      const created = await post({
        ...data,
        quoteId: (await quote.json()).quote.id,
      });
      assert.equal(created.status(), 201, await created.text());
      return (await created.json()).data.id;
    };
    const cancel = async id =>
      assert.ok(
        (
          await ctx.request.put('/api/orders/' + id, {
            data: { status: 'CANCELLED' },
          })
        ).ok(),
      );
    const alerts = async () => {
      const res = await ctx.request.get('/api/admin/notifications');
      assert.equal(res.status(), 200, await res.text());
      return (await res.json()).notifications.filter(n =>
        n.message.includes(sku + '-1'),
      );
    };
    assert.deepEqual(await alerts(), []);
    const first = await order();
    const [alert] = await alerts();
    assert.match(alert.message, /可售 2，预留 1，阈值 2/);
    assert.deepEqual(
      (await alerts()).map(n => n.id),
      [alert.id],
    );
    const edit = async () => {
      await a.goto('/admin/products?id=' + id);
      await button(a, '编辑商品 ' + name).press('Enter');
    };
    await edit();
    await group(1).getByText('已预留 1 · 可售 2').waitFor();
    await group(1).getByLabel('库存总量').fill('0');
    await submit('更新商品', 409);
    assert.equal(await form.getByLabel('品牌').inputValue(), 'North');
    await button(form, '取消').click();
    await cancel(first);
    assert.deepEqual(await alerts(), []);
    const second = await order();
    assert.notEqual((await alerts())[0].id, alert.id);
    await cancel(second);
    await db.review.create({
      data: {
        userId: buyer.id,
        productId: id,
        rating: 5,
        content: 'Preserved review',
      },
    });
    await edit();
    await form.getByText(/最近评价/).click();
    await form.getByText(/Preserved review/).waitFor();
    await group(1).getByLabel('启用规格').uncheck();
    await submit('更新商品', 200);
    assert.equal((await (await browse()).json()).data.variants.length, 1);
    assert.ok(!(await ctx.request.post('/api/cart', { data: line })).ok());
    await edit();
    await form.locator('#edit-status').click();
    await a.getByRole('option', { name: '已归档' }).click();
    await submit('更新商品', 200);
    assert.equal((await browse()).status(), 404);
    assert.equal(await db.review.count({ where: { productId: id } }), 1);
    assert.equal(
      await db.orderItem.count({
        where: { variantId: line.variantId, reservationStatus: 'RELEASED' },
      }),
      2,
    );
    await guest.close();
    console.log(
      'Product operations: timed US/GB, two SKU images/prices, mobile, invalid drafts, two holds and alert cycles, release, disable and preserved history OK',
    );
  });
