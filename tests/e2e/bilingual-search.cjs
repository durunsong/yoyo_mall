const { openFilters } = require('./storefront-search.cjs');
const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');

module.exports = async (db, base, browser) => {
  const category = await db.category.create({
    data: { name: '家具', slug: 'shelves' },
  });
  const create = (name, sku, price, status = 'PUBLISHED') =>
    db.product.create({
      data: {
        name,
        sku,
        price,
        status,
        slug: sku,
        categoryId: category.id,
        inventory: { create: { quantity: 2 } },
      },
    });
  const book = await create('BILLY 书架', 'FURN-9', 55);
  const similar = await create('BILLY Mini', 'FURN-90', 10);
  await create('BILLY 书架 Bookcase bookshelf', 'OLD-9', 1, 'ARCHIVED');
  await db.productVariant.createMany({
    data: [true, false].map(isActive => ({
      productId: book.id,
      price: 55,
      name: 'White',
      isActive,
      sku: isActive ? 'ACTIVE-9' : 'RETIRED-9',
    })),
  });
  await db.inventory.create({
    data: {
      variantId: (
        await db.productVariant.findUniqueOrThrow({
          where: { sku: 'ACTIVE-9' },
        })
      ).id,
      quantity: 2,
    },
  });
  const endpoint = `/api/admin/catalog-translations?kind=product&id=${book.id}&locale=en-US`;
  await adminSession(db, base, async ({ ctx }) => {
    const save = async (published, values, language = 'en-US') => {
      const target = endpoint.replace('en-US', language);
      const { revision } = await (await ctx.request.get(target)).json();
      const changes = Object.entries(values).map(([field, text]) => ({
        field,
        text,
        resource: `product:${book.id}`,
      }));
      assert.equal(
        (
          await ctx.request.put(target, {
            data: { revision, published, changes },
          })
        ).status(),
        200,
      );
    };
    await save(true, { name: book.name }, 'zh-CN');
    await save(true, { name: 'BILLY Bookcase', aliases: 'bookshelf BILLY' });
    await save(false, { description: 'private-preview' });
  });
  for (const mobile of [false, true]) {
    const locale = mobile ? 'zh-CN' : 'en-US';
    const page = await browser.newPage({
      baseURL: base,
      locale,
      hasTouch: mobile,
      viewport: { width: mobile ? 390 : 1280, height: 850 },
    });
    page.setDefaultTimeout(8000);
    await page.route('**/*', r =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
    );
    const main = page.locator('main');
    const go = async path => {
      // Match variant-selection: don't fill the SSR textbox before hydration.
      const ready = page.waitForResponse(r => r.url().includes('/api/announcements?'));
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await ready;
    };
    const action = locator => (mobile ? locator.tap() : locator.press('Enter'));
    const path = (id, zh) => `/${zh ? 'zh-CN' : 'en-US'}/products/${[book, similar].find(p=>p.id===id).slug}`;
    const card = (id, zh) => main.locator(`a[href="${path(id,zh)}"]`).first();
    const check = async (expected, total, zh = mobile) => {
      const response = await page.request.get(
        '/api/products' + new URL(page.url()).search,
      );
      assert.equal(response.status(), 200);
      const { data, pagination } = await response.json();
      assert.equal(pagination.total, total);
      assert.deepEqual(
        data.map(p => p.id),
        expected,
      );
      assert.ok(data.every(p => !('aliases' in p)));
      await main
        .getByText(zh ? `共 ${total} 个商品` : `${total} products total`, {
          exact: true,
        })
        .waitFor();
      for (const id of expected) await card(id,zh).waitFor();
      if (expected.length)
        assert.equal(
          await main
            .locator('a[href*="/products/"]')
            .first()
            .getAttribute('href'),
          path(expected[0], zh),
        );
    };
    assert.equal(
      (await page.request.put(endpoint, { data: {} })).status(),
      401,
    );
    for (const [index, term] of [
      '书架',
      'bookcase',
      'bookshelf',
      'FURN-9',
    ].entries()) {
      await go('/' + locale);
      if (mobile)
        await page
          .getByRole('button', { name: '搜索', exact: true })
          .first()
          .tap();
      const header = page.locator('form[role=search]:visible input');
      await header.fill(term);
      await header.press('Enter');
      await page.waitForURL(
        u =>
          u.pathname === `/${locale}/products` && u.searchParams.get('search') === term,
      );
      const ids = index === 3 ? [book.id, similar.id] : [book.id];
      await check(ids, ids.length);
      await go(
        '/products?category=' +
          category.id +
          '&sortBy=price&sortOrder=asc&inStock=1',
      );
      const sheet = await openFilters(page);
      await sheet.getByRole('textbox').fill(term);
      await action(
        sheet.getByRole('button', {
          name: mobile ? '应用筛选' : 'Apply filters',
        }),
      );
      await page.waitForURL(u => u.searchParams.get('search') === term);
      await check(ids, ids.length);
    }
    for (const term of ['private-preview', 'RETIRED-9', 'OLD-9']) {
      await go('/products?search=' + term);
      await check([], 0);
      await main
        .getByRole('heading', {
          name: mobile ? '没有符合条件的商品' : 'No products found',
        })
        .waitFor();
    }
    await action(
      main.getByRole('button', { name: mobile ? '重置筛选' : 'Reset filters' }),
    );
    await page.waitForURL(base + `/${locale}/products`);
    await go(
      `/products?search=BILLY&category=${category.id}&sortBy=price&sortOrder=asc&limit=1`,
    );
    await check([similar.id], 2);
    await action(main.getByRole('link', { name: '2', exact: true }));
    await page.waitForURL(/page=2/);
    const url = page.url();
    await check([book.id], 2);
    if (!mobile) {
      await page
        .getByRole('button', { name: 'Change language', exact: true })
        .press('Enter');
      await page.getByRole('menuitem', { name: /中文/ }).press('Enter');
      await main
        .getByRole('link', { name: book.name, exact: true })
        .first()
        .waitFor();
      assert.equal(page.url(), url.replace('/en-US/', '/zh-CN/'));
    }
    const localized = url.replace('/en-US/', '/zh-CN/');
    await action(card(book.id,true));
    await page.waitForURL(base + path(book.id,true));
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await check([book.id], 2, true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(page.url(), localized);
    await check([book.id], 2, true);
    await page.close();
    console.log(
      locale,
      'home/list bilingual search, alias, SKU, hidden records, page/API parity, back/reload OK',
    );
  }
};
