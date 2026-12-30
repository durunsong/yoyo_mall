const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');

module.exports = async (db, base, browser) =>
  adminSession(db, base, async ({ ctx, id, localOnly }) => {
    const first = await db.product.findUniqueOrThrow({
      where: { id },
      include: { category: true },
    });
    const other = await db.product.findFirstOrThrow({
      where: { id: { not: id }, status: 'PUBLISHED' },
    });
    const guest = await browser.newContext({
      baseURL: base,
      locale: 'zh-CN',
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    guest.setDefaultTimeout(10000);
    await guest.route('**/*', localOnly);
    try {
      assert.equal(
        (
          await guest.request.patch('/api/categories/' + first.categoryId, {
            data: { slug: 'bad' },
          })
        ).status(),
        401,
      );
      for (const response of [
        await guest.request.post('/api/categories', {
          data: { name: 'Blocked', slug: 'blocked' },
        }),
        await guest.request.delete('/api/categories/' + first.categoryId),
      ])
        assert.equal(response.status(), 401);
      const change = async (session, kind, id, slug) =>
        session.request.patch(`/api/${kind}/${id}`, { data: { slug } });
      assert.equal((await change(guest, 'products', id, 'bad')).status(), 401);
      assert.equal(
        (await change(ctx, 'products', id, 'new-bag')).status(),
        200,
      );
      assert.equal(
        (await change(ctx, 'products', other.id, first.slug)).status(),
        409,
      );
      assert.equal(
        (await change(ctx, 'products', other.id, first.id)).status(),
        409,
      );
      assert.equal(
        (
          await change(ctx, 'categories', first.categoryId, 'new-bags')
        ).status(),
        200,
      );
      assert.equal(
        (
          await change(ctx, 'categories', other.categoryId, first.category.slug)
        ).status(),
        400,
      );
      await assert.rejects(
        db.product.update({
          where: { id: other.id },
          data: { slug: first.slug },
        }),
        { code: 'P2002' },
      );
      assert.equal(
        (await db.product.findUniqueOrThrow({ where: { id: other.id } })).slug,
        other.slug,
      );
      await guest.addCookies([{ name: 'locale', value: 'zh-CN', url: base }]);
      const page = await guest.newPage();
      const go = async path =>
        page.goto(path, { waitUntil: 'domcontentloaded' });
      const card = page
        .getByRole('main')
        .locator('a[href="/en-US/products/new-bag"]')
        .first();
      const filter = `?search=${first.sku}&minPrice=1`;
      const response = await go(
        `/en-US/categories/${first.category.slug}${filter}`,
      );
      assert.equal(response.status(), 200);
      assert.equal(page.url(), base + '/en-US/categories/new-bags' + filter);
      assert.match(await response.text(), /<html[^>]*lang="en-US"/);
      await card.waitFor();
      await page.getByRole('main').locator('[name=maxPrice]').fill('51');
      await page.getByRole('main').locator('[name=maxPrice]').press('Enter');
      await page.waitForURL(
        url =>
          url.searchParams.get('category') === 'new-bags' &&
          url.searchParams.get('maxPrice') === '51',
      );
      await card.tap();
      await page.waitForURL(base + '/en-US/products/new-bag');
      const heading = page
        .getByRole('heading', { name: first.name, exact: true })
        .first();
      await heading.waitFor();
      for (const path of [
        `/products/${id}?lang=zh-CN`,
        `/products/${first.slug}?lang=zh-CN`,
        `/zh-CN/products/${id}`,
        `/zh-CN/products/${first.slug}?tab=reviews`,
      ]) {
        const r = await guest.request.get(path, { maxRedirects: 1 });
        assert.equal(r.status(), 200, path);
        assert.match(await r.text(), /<html[^>]*lang="zh-CN"/);
        if (path.endsWith('reviews'))
          assert.equal(r.url(), base + '/zh-CN/products/new-bag?tab=reviews');
      }
      await go('/en-US/products?category=' + first.category.slug);
      await card.waitFor();
      await db.$transaction(
        async tx => {
          await tx.$executeRaw`LOCK TABLE catalog_paths IN ACCESS EXCLUSIVE MODE`;
          const r = await go('/en-US/products/new-bag');
          assert.equal(r.status(), 503);
          assert.equal(r.headers()['retry-after'], '30');
        },
        { timeout: 20000 },
      );
      await page.getByRole('link', { name: /Retry/ }).press('Enter');
      await heading.waitFor();
      await db.product.update({ where: { id }, data: { status: 'ARCHIVED' } });
      await db.category.update({
        where: { id: first.categoryId },
        data: { isActive: false },
      });
      for (const path of [
        '/fr-FR/products/new-bag',
        '/en-US/products/new-bag',
        '/zh-CN/products/missing',
        '/en-US/categories/new-bags',
        `/products/${first.slug}`,
      ])
        assert.equal((await guest.request.get(path)).status(), 404, path);
      assert.equal(
        (await guest.cookies()).find(c => c.name === 'locale').value,
        'zh-CN',
      );
      console.log(
        'Localized links: historical IDs, slug rotation, collisions, category filter, mobile, 404 vs 503 and retry OK',
      );
    } finally {
      await guest.close();
    }
  });
