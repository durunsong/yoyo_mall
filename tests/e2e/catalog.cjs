const { openFilters } = require('./storefront-search.cjs');
// Start a local production build against yoyo_catalog_test with socket_timeout=2.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_catalog_test');
assert.equal(process.env.YOYO_CATALOG_TEST, '1');
const prisma = createPrisma();
const base = 'http://127.0.0.1:35014';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    // Seed before the first storefront read populates the public category cache.
    const code = 'SKU' + randomUUID().slice(0, 8);
    const parent = await prisma.category.create({
      data: { name: code + 'Parent', slug: code },
    });
    const child = await prisma.category.create({
      data: {
        parentId: parent.id,
        name: code + 'Child',
        slug: code + '-child',
      },
    });
    for (const [i, price] of [20, 10, 5, 60, 15].entries()) {
      await prisma.product.create({
        data: {
          name: i ? code + ' Similar ' + i : 'Exact ' + code,
          price,
          sku: i ? randomUUID() : code,
          slug: randomUUID(),
          categoryId: child.id,
          status: i === 4 ? 'DRAFT' : 'PUBLISHED',
          inventory: { create: { quantity: i === 2 ? 0 : 2 } },
        },
      });
    }
    await require('./market-catalog.cjs')(prisma,base);
    await require('./search-prompts.cjs')(prisma, base, browser);
    await require('./bilingual-search.cjs')(prisma, base, browser);
    for (const mobile of [false, true]) {
      const ctx = await browser.newContext({
        baseURL: base,
        locale: mobile ? 'zh-CN' : 'en-US',
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1280, height: 900 },
        hasTouch: mobile,
      });
      ctx.setDefaultTimeout(10000);
      await ctx.route('**/*', r => {
        const u = new URL(r.request().url());
        return u.origin === base && !u.pathname.startsWith('/_next/image')
          ? r.continue()
          : r.abort();
      });
      const p = await ctx.newPage();
      const main = p.locator('main');
      const go = path => p.goto(path, { waitUntil: 'domcontentloaded' });
      const action = locator =>
        mobile ? locator.tap() : locator.press('Enter');
      await go(mobile ? '/zh-CN' : '/en-US');
      await go('/categories');
      await action(
        main.getByRole('link', { name: new RegExp(code + 'Parent') }),
      );
      await p.waitForURL('**/categories/' + code);
      await main
        .getByRole('link', { name: 'Exact ' + code, exact: true })
        .first()
        .waitFor();
      assert.equal(await main.getByText(code + ' Similar 4').count(), 0);
      await go(
        '/products?category=' +
          parent.id +
          '&limit=1&sortBy=name&sortOrder=asc',
      );
      await main.getByRole('combobox').filter({ hasText: /A.*Z/ }).waitFor();
      const sheet = await openFilters(p);
      await sheet.getByRole('textbox').fill(code);
      await sheet.locator('[name=minPrice]').fill('0');
      await sheet.locator('[name=maxPrice]').fill('25');
      await sheet.getByRole('checkbox').check();
      await action(
        sheet.getByRole('button', {
          name: mobile ? '应用筛选' : 'Apply filters',
        }),
      );
      await p.waitForURL(/inStock=1/);
      await main
        .getByRole('link', { name: 'Exact ' + code, exact: true })
        .first()
        .waitFor();
      await action(main.getByRole('link', { name: '2', exact: true }));
      await p.waitForURL(/page=2/);
      const url = p.url();
      const link = main
        .getByRole('link', { name: code + ' Similar 1', exact: true })
        .first();
      await action(link);
      await p.waitForURL('**/products/*');
      await p.goBack({ waitUntil: 'domcontentloaded' });
      await link.waitFor();
      assert.equal(p.url(), url);
      await go(url);
      await link.waitFor();
      await openFilters(p);
      await sheet.locator('[name=maxPrice]').fill('9');
      await action(
        sheet.getByRole('button', {
          name: mobile ? '应用筛选' : 'Apply filters',
        }),
      );
      await main
        .getByRole('heading', {
          name: mobile ? '没有符合条件的商品' : 'No products found',
        })
        .waitFor();
      assert.equal(new URL(p.url()).searchParams.has('page'), false);
      await go('/products?category=absent-' + code);
      await main
        .getByText(mobile ? /分类已失效/ : /category is unavailable/)
        .waitFor();
      await action(
        main.getByRole('button', {
          name: mobile ? '重置筛选' : 'Reset filters',
        }),
      );
      await p.waitForURL(base + (mobile ? '/zh-CN' : '/en-US') + '/products');
      await prisma.$transaction(
        async tx => {
          await tx.$executeRaw`LOCK TABLE products IN ACCESS EXCLUSIVE MODE`;
          await go('/products?category=' + code + '&search=' + code);
          await main
            .getByRole('button', {
              name: mobile ? /加载失败/ : /Unable to load products/,
            })
            .waitFor();
        },
        { timeout: 20000 },
      );
      await action(
        main.getByRole('button', {
          name: mobile ? /加载失败/ : /Unable to load products/,
        }),
      );
      await main
        .getByRole('link', { name: 'Exact ' + code, exact: true })
        .first()
        .waitFor();
      console.log(
        mobile ? 'zh-CN mobile' : 'en-US keyboard',
        'parent/child, filters, SKU first, page/back/share, clear invalid, DB timeout/retry OK',
      );
      await ctx.close();
    }
    await require('./rates.cjs')(prisma, base);
    await require('./catalog-transfer.cjs')(prisma, base);
    await prisma.translationBudget.create({
      data: { id: 'global', daily: 100000, monthly: 100000, concurrency: 4 },
    });
    await require('./translation-drafts.cjs')(prisma, base);
    await require('./market-discovery.cjs')(prisma, base);
    await require('./search-outcomes.cjs')(prisma, base);
    await require('./translation-jobs.cjs')(prisma, base);
    await require('./translation-changes.cjs')(prisma, base);
    await require('./translation-usage.cjs')(prisma, base);
    await require('./translation-inline.cjs')(prisma, base);
    await require('./translation-release.cjs')(prisma, base);
    await require('./product-release.cjs')(prisma, base);
    await require('./localized-search.cjs')(prisma, base);
    await require('./merchandising-worker.cjs')(prisma, base);
    await require('./service-worker.cjs')(prisma, base);
    await require('./offer-worker.cjs')(prisma, base);
  } finally {
    await browser.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
