const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base, browser) => {
  const p = await db.product.create({
    data: {
      name: 'IKEA BILLY 书架',
      shortDesc: '可调层板',
      description: '白色书架',
      sku: 'BILLY',
      slug: 'billy',
      price: 55,
      status: 'PUBLISHED',
      category: { create: { name: '家具', slug: 'furniture' } },
      images: {
        create: [
          {
            url: 'https://example.invalid/white.png',
            alt: '白色正面',
            sortOrder: 0,
          },
          {
            url: 'https://example.invalid/side.png',
            alt: '侧面',
            sortOrder: 1,
          },
        ],
      },
    },
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });
  const v = await db.productVariant.create({
    data: {
      name: '白色',
      productId: p.id,
      imageId: p.images[0].id,
      price: 59,
      sku: 'BILLY-W',
      inventory: { create: { quantity: 8, reservedQuantity: 2 } },
      attributes: { create: { name: '颜色', value: '白色' } },
    },
  });
  const customer = await browser.newPage({ baseURL: base });
  customer.setDefaultTimeout(8000);
  await customer.route('**/*', r =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  const endpoint = `/api/admin/catalog-translations?kind=product&id=${p.id}&locale=en-US`;
  const detail = `/api/products/${p.id}`;
  const get = async path => {
    const result = await customer.request.get(path);
    assert.equal(result.status(), 200);
    return (await result.json()).data;
  };
  const confirm = (kind, id) =>
    JSON.parse(
      require('node:child_process').execFileSync(
        process.execPath,
        [
          '--require',
          'tsx/cjs',
          'scripts/confirm-catalog-source.ts',
          kind,
          id,
          'zh-CN',
          '--apply',
        ],
        { encoding: 'utf8' },
      ),
    );
  assert.equal(
    (await customer.request.put(endpoint, { data: {} })).status(),
    401,
  );
  for (const [kind, id] of [
    ['product', p.id],
    ['category', p.categoryId],
  ]) {
    assert.ok(confirm(kind, id).count > 0);
    assert.equal(confirm(kind, id).count, 0);
  }
  assert.equal(
    (await db.product.findUniqueOrThrow({ where: { id: p.id } })).name,
    p.name,
  );
  await adminSession(db, base, async ({ a, ctx, email }) => {
    await db.review.create({
      data: {
        productId: p.id,
        userId: (await db.user.findUniqueOrThrow({ where: { email } })).id,
        rating: 5,
        images: [],
        content: '收到书架了',
      },
    });
    await a.goto('/admin/products');
    await a.getByPlaceholder('搜索分类...').fill('家具');
    await a.getByRole('button', { name: '编辑分类' }).press('Enter');
    const button = name => a.getByRole('button', { name, exact: true });
    const publish = async () => {
      const pending = a.waitForResponse(
        r =>
          r.url().includes('/catalog-translations') &&
          r.request().method() === 'PUT',
      );
      await button('发布译文').press('Enter');
      assert.equal((await pending).status(), 200);
      await a.getByText('译文已发布', { exact: true }).waitFor();
    };
    await button('编辑译文').press('Enter');
    await a.getByLabel('分类名称 · en-US').fill('Furniture');
    await publish();
    await a.keyboard.press('Escape');
    await a.setViewportSize({ width: 390, height: 844 });
    await button('编辑商品 IKEA BILLY 书架').press('Enter');
    await button('编辑译文').press('Enter');
    const fill = (key, value) =>
      a
        .getByLabel(key + ' · en-US', { exact: true })
        .first()
        .fill(value);
    for (const [key, value] of Object.entries({
      商品名称: 'IKEA BILLY Bookcase',
      卖点: 'Adjustable shelves',
      商品描述: 'White bookcase',
      'SEO 标题': 'BILLY shelving',
      'SEO 描述': 'BILLY description',
      规格名称: 'White',
      属性名: 'Color',
      属性值: 'White',
      图片替代文本: 'Front view',
    }))
      await fill(key, value);
    await a
      .getByText('发布预览：IKEA BILLY Bookcase', { exact: true })
      .waitFor();
    await publish();
    const snapshot = async () => (await ctx.request.get(endpoint)).json();
    const before = await snapshot();
    const productName = {
      resource: `product:${p.id}`,
      field: 'name',
      text: 'Wrong',
    };
    const patch = (changes, revision = before.revision) =>
      ctx.request.put(endpoint, {
        data: { changes, revision, published: true },
      });
    assert.equal(
      (await patch([productName, { ...productName, field: 'price' }])).status(),
      400,
    );
    assert.deepEqual(await snapshot(), before);
    for (const lang of ['zh-CN', 'en-US']) {
      const en = lang === 'en-US';
      const name = en ? 'IKEA BILLY Bookcase' : p.name;
      await customer.goto('/' + lang);
      await customer.goto('/categories');
      await customer
        .getByText(en ? 'Furniture' : '家具', { exact: true })
        .first()
        .waitFor();
      await customer.goto('/products?category=furniture');
      await customer.getByText(name, { exact: true }).first().waitFor();
      await customer.goto(`/products/${p.id}?lang=${lang}`);
      await customer
        .getByRole('heading', { name, exact: true })
        .first()
        .waitFor();
      await customer.waitForLoadState('networkidle');
      await customer
        .getByRole('button', { name: en ? /White/ : /白色/ })
        .first()
        .press('Enter');
      await customer
        .getByText(en ? /Color: White/ : /颜色: 白色/)
        .first()
        .waitFor();
      if (en) {
        assert.match(await customer.title(), /BILLY shelving/);
        assert.equal(
          await customer
            .locator('meta[name=description]')
            .getAttribute('content'),
          'BILLY description',
        );
      }
      const item = await get(detail);
      assert.equal(item.name, name);
      assert.equal(item.slug, p.slug);
      assert.equal(item.reviews[0].content, '收到书架了');
      assert.equal(
        (await get('/api/categories/' + p.categoryId)).name,
        en ? 'Furniture' : '家具',
      );
      assert.equal(
        (await get('/api/products?category=' + p.categoryId))[0].name,
        name,
      );
      assert.equal(item.shortDesc, en ? 'Adjustable shelves' : '可调层板');
      assert.equal(item.description, en ? 'White bookcase' : '白色书架');
      const [live] = (await get(detail + '/realtime')).variants;
      assert.deepEqual(
        [
          live.id,
          live.name,
          live.sku,
          live.availableQuantity,
          live.price,
          live.imageId,
        ],
        [v.id, en ? 'White' : '白色', v.sku, 6, 59, p.images[0].id],
      );
    }
    await fill('卖点', 'Hidden draft');
    await button('保存译文草稿').press('Enter');
    await a.getByText('草稿已保存', { exact: true }).waitFor();
    assert.equal((await get(detail)).shortDesc, '可调层板');
    await button('选中此草稿发布').press('Enter');
    await publish();
    assert.equal((await get(detail)).shortDesc, 'Hidden draft');
    await fill('卖点', '');
    await publish();
    assert.equal((await get(detail)).shortDesc, '可调层板');
    assert.equal((await patch([productName])).status(), 409);
    const images = p.images
      .slice()
      .reverse()
      .map(({ id, url, alt }, sortOrder) => ({ id, url, alt, sortOrder }));
    const invalid = await ctx.request.patch(detail, {
      data: { images: [images[0], images[0]] },
    });
    assert.equal(invalid.status(), 400);
    assert.deepEqual(
      (await get(detail)).images.map(i => i.id),
      p.images.map(i => i.id),
    );
    const changed = await ctx.request.patch(detail, { data: { images } });
    assert.equal(changed.status(), 200);
    const sorted = await get(detail);
    assert.deepEqual(
      sorted.images.map(i => [i.id, i.alt]),
      [
        [images[0].id, '侧面'],
        [images[1].id, 'Front view'],
      ],
    );
    assert.equal(
      (await get(detail + '/realtime')).variants[0].imageId,
      p.images[0].id,
    );
    await customer.goto(`/products/${p.id}?lang=en-US`);
    await customer.waitForLoadState('networkidle');
    await customer
      .getByRole('button', { name: /White/ })
      .first()
      .press('Enter');
    await customer
      .getByRole('button', { name: 'View image 2', pressed: true })
      .first()
      .waitFor();
    assert.ok(await customer.locator('img[alt="Front view"]').count());
    await db.productVariant.update({
      where: { id: v.id },
      data: { isActive: false },
    });
    assert.deepEqual((await get(detail)).variants, []);
    assert.deepEqual((await get(detail + '/realtime')).variants, []);
    await db.product.update({ where: { id: p.id }, data: { status: 'DRAFT' } });
    assert.equal((await customer.request.get(detail)).status(), 404);
    console.log(
      'Catalog translations, same IDs, source confirmation x2, stale edit, image order, withdrawal OK',
    );
  });
  await customer.close();
};
