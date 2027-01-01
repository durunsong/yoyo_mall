// Build with NEXT_PUBLIC_APP_URL=http://127.0.0.1:35016. Run with socket_timeout=2.
const { chromium } = require('playwright');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { createPrisma } = require('../../prisma/client.cjs');
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/yoyo_indexing_test');
assert.equal(process.env.YOYO_INDEXING_TEST, '1');
const prisma = createPrisma();
const base = 'http://127.0.0.1:35016';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const make = async i => {
      const key = randomUUID();
      return prisma.product.create({
        data: {
          name: 'Item ' + key.slice(0, 8),
          slug: key,
          sku: key,
          shortDesc: 'Travel bag </script>',
          status: i === 2 ? 'DRAFT' : 'PUBLISHED',
          category: { create: { name: key, slug: key, isActive: i !== 2 } },
          images: { create: { url: '/icons/web-icon.svg' } },
          price: 12 + i,
          currency: i ? 'EUR' : 'USD',
          inventory: { create: { quantity: i ? 0 : 1 } },
        },
      });
    };
    const [a, b, c] = await Promise.all([0, 1, 2].map(make));
    const ctx = await browser.newContext({ baseURL: base });
    ctx.setDefaultTimeout(10000);
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url());
      return u.origin === base && !u.pathname.startsWith('/_next/image')
        ? r.continue()
        : r.abort();
    });
    const p = await ctx.newPage();
    const go = path => p.goto(path, { waitUntil: 'domcontentloaded' });
    const get = async path => {
      const r = await ctx.request.get(path);
      assert.equal(r.status(), 200, path);
      return r.text();
    };
    const xml = await get('/sitemap.xml');
    const robots = await get('/robots.txt');
    assert.ok(robots.includes(base + '/sitemap.xml'));
    for (const path of ['/account', '/checkout', '/cart', '/payment'])
      assert.ok(robots.includes('Disallow: ' + path));
    for (const text of [
      '/account',
      '/cart',
      '/checkout',
      '/payment',
      c.id,
      c.slug,
      c.categoryId,
    ])
      assert.ok(!xml.includes(text));
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    assert.ok(urls.length >= 11);
    for (const url of urls) {
      assert.equal(new URL(url).origin, base);
      await get(url);
    }
    console.log('robots + sitemap public URLs:', urls.length);
    for (const lang of ['zh-CN', 'en-US']) {
      for (const item of [a, b]) {
        const path = '/products/' + item.id + '?lang=' + lang;
        const canonical = `${base}/${lang}/products/${item.slug}`;
        assert.ok(urls.includes(canonical));
        assert.ok(!urls.includes(base + path));
        assert.equal((await go(path + '&tab=reviews')).status(), 200);
        // Next streams tags for browsers; link unfurlers must receive a complete head.
        const response = await ctx.request.get(path, {
          headers: { 'user-agent': 'facebookexternalhit/1.1' },
        });
        const head = (await response.text()).split('</head>')[0];
        assert.ok(head.includes(`rel="canonical" href="${canonical}"`));
        assert.ok(head.includes(item.name));
        assert.ok(head.includes('property="og:image"'));
        const attr = (selector, key) => p.locator(selector).getAttribute(key);
        assert.equal(await attr('link[rel=canonical]', 'href'), canonical);
        assert.equal(await p.locator('html').getAttribute('lang'), lang);
        assert.ok((await p.title()).includes(item.name));
        assert.ok(
          (await p.title()).includes(
            lang === 'zh-CN' ? '商品详情' : 'Product details',
          ),
        );
        assert.equal(
          await attr('meta[property="og:image"]', 'content'),
          base + '/icons/web-icon.svg',
        );
        for (const locale of ['zh-CN', 'en-US'])
          assert.equal(
            await attr(`link[hreflang="${locale}"]`, 'href'),
            `${base}/${locale}/products/${item.slug}`,
          );
        await p
          .getByRole('heading', { name: item.name, exact: true })
          .first()
          .waitFor();
        await p.waitForFunction(
          () =>
            document.querySelectorAll('script[type="application/ld+json"]')
              .length === 1,
        );
        const data = JSON.parse(
          await p.locator('script[type="application/ld+json"]').textContent(),
        );
        assert.equal(data.description, item.shortDesc);
        assert.equal(data.offers.priceCurrency, item.currency);
        assert.equal(data.offers.price, Number(item.price));
        assert.equal(
          data.offers.availability,
          'https://schema.org/' + (item === a ? 'InStock' : 'OutOfStock'),
        );
        assert.equal(data.aggregateRating, undefined);
        assert.equal((await go('/products/' + item.id)).status(), 200);
        await p
          .getByRole('heading', { name: item.name, exact: true })
          .first()
          .waitFor();
      }
      for (const id of [c.id, randomUUID()])
        assert.equal(
          (await go('/products/' + id + '?lang=' + lang)).status(),
          404,
        );
      const path = '/products/' + a.id + '?lang=' + lang;
      await prisma.$transaction(
        async tx => {
          await tx.$executeRaw`LOCK TABLE products IN ACCESS EXCLUSIVE MODE`;
          const failed = await go(path);
          assert.equal(failed.status(), 503);
          assert.equal(failed.headers()['x-robots-tag'], 'noindex');
          assert.match(failed.headers()['cache-control'], /no-store/);
          assert.equal(
            await p.locator('script[type="application/ld+json"]').count(),
            0,
          );
        },
        { timeout: 20000 },
      );
      await p
        .getByRole('link', { name: lang === 'zh-CN' ? /重试/ : /Retry/ })
        .press('Enter');
      await p
        .getByRole('heading', { name: a.name, exact: true })
        .first()
        .waitFor();
      console.log(
        lang,
        'historic ID, head, prices, stock, 404 vs 503 → retry OK',
      );
    }
    await require('./localized-index.cjs')(prisma, base, browser);
    await require('./catalog-links.cjs')(prisma, base, browser);
  } finally {
    await browser.close();
  }
})()
  .finally(() => prisma.$disconnect())
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
