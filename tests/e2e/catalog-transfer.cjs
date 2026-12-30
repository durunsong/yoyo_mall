const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base) =>
  adminSession(db, base, async ({ a, ctx, id, login, localOnly }) => {
    const endpoint = '/api/products/bulk';
    const market = await db.marketConfig.create({
      data: {
        countryCode: 'NZ',
        countryName: 'New Zealand',
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: {
          create: { name: 'Transfer', code: 'Transfer', baseFee: 0 },
        },
      },
    });
    const img = await db.productImage.create({
      data: { productId: id, url: 'https://example.invalid/blue.png' },
    });
    const p = await db.product.update({
      where: { id },
      data: {
        name: 'Blue jar',
        description: 'keep',
        variants: {
          create: ['Blue', 'Green'].map(name => ({
            name,
            sku: 'JAR-' + name,
            price: 33,
            imageId: img.id,
            inventory: { create: { quantity: 5, reservedQuantity: 1 } },
            attributes: { create: { name: 'Color', value: name } },
          })),
        },
      },
      include: { variants: true },
    });
    for (const [locale, text] of [
      ['zh-CN', '蓝色罐子'],
      ['en-US', 'Blue jar'],
    ])
      await db.catalogTranslation.create({
        data: {
          resource: 'product:' + id,
          field: 'name',
          locale,
          text,
          sourceVersion: 'initial',
          published: true,
        },
      });
    const unit = 'variant:' + p.variants[0].id;
    await db.marketPrice.create({
      data: {
        marketId: market.id,
        currency: 'USD',
        unit,
        enabled: true,
        price: 27,
        revision: 1,
        operator: 'fixture',
      },
    });
    const guest = await a.context().browser().newContext({ baseURL: base });
    try {
      await guest.route('**/*', localOnly);
      const exportData = { action: 'export', productIds: [id] };
      const deny = async () =>
        guest.request.post(endpoint, { data: exportData });
      assert.equal((await deny()).status(), 403);
      const page = await guest.newPage();
      await login(page, guest);
      assert.equal((await deny()).status(), 403);
      await a.goto('/admin/products?id=' + id);
      await a
        .getByRole('checkbox', { name: '选择商品 Blue jar' })
        .press('Space');
      const press = name =>
        a.getByRole('button', { name, exact: true }).press('Enter');
      await press('导入与复制');
      const editor = a.getByLabel('目录内容');
      const [download] = await Promise.all([
        a.waitForEvent('download'),
        press('导出所选'),
      ]);
      assert.equal(download.suggestedFilename(), 'catalog-v1.json');
      const raw = await editor.inputValue();
      const file = JSON.parse(raw);
      const [row] = file.rows;
      assert.equal(file.version, 1);
      assert.equal(row.variants.length, 2);
      assert.equal(row.translations.length, 2);
      assert.equal(row.prices[0].unit, unit);
      assert.doesNotMatch(raw, /reservedQuantity|orderItems|reviews/);
      const upload = () =>
        a.getByLabel('读取目录文件').setInputFiles({
          name: 'catalog.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(file)),
        });
      const wait = async name => {
        const [r] = await Promise.all([
          a.waitForResponse(r => r.url() === base + endpoint),
          press(name),
        ]);
        assert.equal(r.status(), 200);
        return (await r.json()).results;
      };
      row.prices[0].price = '28';
      row.description = '';
      const sku = row.variants[1].sku;
      row.variants[1].sku = row.variants[0].sku;
      await upload();
      assert.equal((await wait('预检'))[0].error, 'variants.1.sku');
      await a.getByText(/第 1 行.*variants.1.sku/).waitFor();
      row.variants[1].sku = sku;
      await upload();
      assert.equal((await wait('预检'))[0].status, 'update');
      await db.product.update({ where: { id }, data: { brand: 'new' } });
      assert.equal((await wait('确认导入'))[0].error, 'revision');
      assert.equal(
        (await db.marketPrice.findFirstOrThrow({ where: { unit } })).revision,
        1,
      );
      const fresh = await (
        await ctx.request.post(endpoint, { data: exportData })
      ).json();
      row.revision = fresh.rows[0].revision;
      row.brand = '';
      await upload();
      await wait('预检');
      assert.equal((await wait('确认导入'))[0].status, 'saved');
      assert.equal((await wait('预检'))[0].status, 'replayed');
      const reread = await (
        await ctx.request.post(endpoint, { data: exportData })
      ).json();
      const after = reread.rows[0];
      assert.equal(after.prices[0].price, '28');
      assert.equal(after.description, 'keep');
      assert.equal(after.brand, 'new');
      assert.deepEqual(after.translations, row.translations);
      assert.deepEqual(after.variants, row.variants);
      assert.deepEqual(after.images, row.images);
      await a.setViewportSize({ width: 390, height: 812 });
      await press('复制为草稿');
      await a.waitForFunction(() =>
        document.querySelector('textarea')?.value.includes('"create"'),
      );
      const copy = JSON.parse(await editor.inputValue());
      const c = copy.rows[0];
      c.sku = row.sku;
      c.variants.forEach((v, i) => (v.sku = 'NEW-' + i));
      await editor.fill(JSON.stringify(copy));
      assert.equal((await wait('预检'))[0].error, 'sku');
      c.sku = 'NEW-JAR';
      await editor.fill(JSON.stringify(copy));
      assert.equal((await wait('预检'))[0].status, 'create');
      const [made] = await wait('确认导入');
      assert.equal(made.status, 'saved');
      const clone = made.productId;
      const again = await ctx.request.post(endpoint, {
        data: { action: 'confirm', file: copy },
      });
      assert.equal((await again.json()).results[0].productId, clone);
      const audit = async objectId =>
        (
          await (
            await ctx.request.get('/api/admin/audit', { params: { objectId } })
          ).json()
        ).events;
      const history = await audit(id);
      for (const action of ['export', 'import.update'])
        assert(
          history.some(
            e => e.action === action && e.result === 'SUCCEEDED' && e.version,
          ),
        );
      assert(history.some(e => e.action === 'export' && e.result === 'DENIED'));
      assert(!JSON.stringify(history).match(/jar|example.invalid|罐子/i));
      assert.equal(
        (await audit(clone)).filter(e => e.action === 'import.create').length,
        1,
      );
      const path = '/api/products/' + clone;
      const publish = async data =>
        ctx.request.patch(path, { data: { status: 'PUBLISHED', ...data } });
      assert.equal((await guest.request.get(path)).status(), 404);
      assert.equal((await publish({ sku: row.sku })).status(), 400);
      assert.equal((await publish({})).status(), 409);
      const draft = await db.product.findUniqueOrThrow({
        where: { id: clone },
        include: {
          variants: { include: { inventory: true } },
          reviews: true,
          orderItems: true,
        },
      });
      assert.equal(draft.status, 'DRAFT');
      assert.equal(draft.orderItems.length + draft.reviews.length, 0);
      assert.ok(
        draft.variants.every(
          v => !v.inventory.quantity && !v.inventory.reservedQuantity,
        ),
      );
      assert.equal(
        await db.catalogTranslation.count({
          where: { resource: 'product:' + clone },
        }),
        2,
      );
      assert.equal(
        await db.marketPrice.count({
          where: { unit: { in: draft.variants.map(v => 'variant:' + v.id) } },
        }),
        1,
      );
      await db.inventory.updateMany({
        where: { variantId: { in: draft.variants.map(v => v.id) } },
        data: { quantity: 2 },
      });
      assert.equal((await publish({})).status(), 200);
      assert.equal((await guest.request.get(path)).status(), 200);
      console.log(
        'Catalog transfer: two languages, two SKUs, file, duplicate, stale, 27 → 28 USD, replay, mobile copy, stock check, admin-only OK',
      );
    } finally {
      await guest.close();
    }
  });
