const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createPrisma } = require('../../prisma/client.cjs');
const base = process.env.AUTH_URL,
  uri = new URL(process.env.DATABASE_URL);
assert.equal(base, 'http://127.0.0.1:35058');
assert.equal(uri.hostname, '127.0.0.1');
assert.equal(uri.pathname, '/yoyo_catalog_test');
assert.equal(process.env.YOYO_L10N_JOURNEY_TEST, '1');
assert.equal(process.env.YOYO_CATALOG_TEST, '1');
assert(!process.env.STRIPE_SECRET_KEY && !process.env.RESEND_API_KEY);
require('tsx/cjs');
const {
  language,
  product,
  discover,
  notice,
  policy,
  press,
  write,
} = require('./l10n-admin.cjs');
const { sample } = require('./l10n-copy.cjs');
const db = createPrisma(),
  en = 'en-US',
  ja = 'ja-JP',
  fr = 'fr-FR';
const words = {};
for (const [code, values] of [
  [en, ['Shirts', 'Cotton shirt', 'Black', 'White']],
  [
    ja,
    [
      '夏の服',
      '手直しシャツ',
      '黒',
      '白',
      '夏服を探す',
      '夏の人気商品',
      '夏服',
      '今週のお勧め',
      '綿シャツ',
    ],
  ],
  [
    fr,
    [
      'Chemises',
      'T-shirt en coton',
      'Noir',
      'Blanc',
      'Chercher un haut',
      'Sélection été',
      'Tenues légères',
      'Choix du jour',
      'Maillot coton',
    ],
  ],
]) {
  words[code] = Object.fromEntries(
    [
      '夏季短袖',
      '棉质短袖',
      '黑色',
      '白色',
      '找夏装',
      '夏季热卖',
      '夏装',
      '本周推荐',
      '棉衫',
      '黑色 M',
      '白色 S',
    ].map((text, i) => [
      text,
      i === 9 ? values[2] + ' M' : i === 10 ? values[3] + ' S' : values[i],
    ]),
  );
}
async function market(a, code, blocked) {
  console.log('market', code, blocked);
  const country = code.slice(-2);
  await a.goto('/admin/settings');
  const region = a.locator('section[aria-labelledby="market-heading"]');
  await region
    .getByRole('combobox', { name: '选择市场', exact: true })
    .selectOption(country);
  const button = name => region.getByRole('button', { name, exact: true });
  if (blocked) {
    await region.getByRole('checkbox', { name: code, exact: true }).check();
    await write(
      a,
      '/api/admin/sales-markets',
      () => press(region, '保存市场草稿'),
      'PUT',
    );
    await region.getByText('市场设置已更新').waitFor();
  }
  const report = await require('./market-activation.cjs').preview(
    a,
    button,
    '预览并检查',
  );
  const failures = report.issues.filter(i => i.blocking).map(i => i.reason);
  if (blocked) {
    console.log(code, 'blocked', failures);
    assert(
      failures.some(r => r.includes('shipping')),
      JSON.stringify(failures),
    );
    assert(await button('发布市场').isDisabled());
    return;
  }
  assert(report.ready, JSON.stringify(failures));
  await write(
    a,
    '/api/admin/sales-markets',
    () => press(region, '发布市场'),
    'PUT',
  );
  console.log('Market enabled', country);
}
async function seed(operator) {
  await db.systemSettings.create({
    data: {
      id: 'global',
      defaultLanguage: 'zh-CN',
      defaultCountry: 'US',
      defaultCurrency: 'USD',
      languageDirectory: [
        { code: 'zh-CN', state: 'published' },
        { code: en, state: 'published', source: 'zh-CN', autoTranslate: true },
      ],
    },
  });
  await db.translationBudget.create({
    data: { id: 'global', daily: 100000, monthly: 100000, concurrency: 4 },
  });
  for (const locale of [en, ja])
    await db.translationService.create({
      data: { locale, scope: 'catalog', mode: 'economy' },
    });
  for (const [countryCode, currency, rate] of [
    ['US', 'USD', 1],
    ['JP', 'JPY', 100],
    ['FR', 'EUR', 0.8],
  ]) {
    await db.marketConfig.create({
      data: {
        countryCode,
        countryName: countryCode,
        currency,
        salesEnabled: countryCode === 'US',
        allowedCurrencies: [currency],
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: {
          create: {
            code: countryCode,
            name: countryCode,
            baseFee: 0,
            carrierCodes: ['UPS'],
          },
        },
      },
    });
    if (currency !== 'USD')
      await db.rateVersion.create({
        data: {
          pair: currency + '/USD',
          revision: 1,
          base: 'USD',
          target: currency,
          rate,
          precision: currency === 'JPY' ? 0 : 2,
          adjustment: 0,
          rounding: 'HALF_UP',
          reversible: false,
          startsAt: new Date(Date.now() - 60000),
          endsAt: new Date(Date.now() + 3600000),
          source: 'fixture',
          operator,
        },
      });
  }
  const old = await db.order.create({
    data: {
      userId: operator,
      orderNumber: 'LEGACY-01',
      currency: 'USD',
      subtotal: 12,
      totalAmount: 12,
      items: {
        create: {
          quantity: 1,
          unitPrice: 12,
          totalPrice: 12,
          productSnapshot: { name: '旧书架' },
        },
      },
    },
  });
  await db.category.createMany({
    data: Array.from({ length: 65 }, (_, i) => ({
      name: '压测样本' + i,
      slug: randomUUID(),
    })),
  });
  const category = await db.category.create({
    data: { name: '夏季短袖', slug: 'summer' },
  });
  return { category, old };
}
async function journey({ a, ctx, email, id, localOnly, login }) {
  ctx.setDefaultTimeout(12000);
  a.setDefaultNavigationTimeout(15000);
  const admin = await db.user.findUniqueOrThrow({ where: { email } });
  const { category, old } = await seed(admin.id);
  const fresh = async () => {
    const c = await ctx.browser().newContext({ baseURL: base, locale: en });
    c.setDefaultTimeout(12000);
    await c.route('**/*', localOnly);
    return c;
  };
  const staff = await fresh(),
    second = await staff.newPage();
  await login(second, staff, true);
  const buyers = {};
  for (const code of [ja, fr, 'loaded']) {
    const c = await fresh(),
      page = await c.newPage();
    const mail = await login(page, c);
    const user = await db.user.findUniqueOrThrow({ where: { email: mail } });
    buyers[code] = { page, user };
  }
  await db.product.update({ where: { id }, data: { status: 'DRAFT' } });
  await ctx.addCookies([{ name: 'locale', value: 'zh-CN', url: base }]);
  let first;
  async function checkpoint(stage) {
    const pid = Number(process.env.JOURNEY_PID);
    process.kill(pid, 0);
    const children = execFileSync('ps', ['-axo', 'pid=,pgid=,comm='], {
      encoding: 'utf8',
    })
      .trim()
      .split('\n')
      .map(l => l.trim().split(/\s+/))
      .filter(([, group]) => Number(group) === pid)
      .map(([p]) => p)
      .sort();
    assert(children.length > 1);
    const html = await (await ctx.request.get('/en-US')).text();
    const assets = html.match(/src="\/_next\/static\/[^"?]+/g);
    assert(assets?.length);
    const hash = createHash('sha256')
      .update(JSON.stringify(assets))
      .digest('hex');
    const revision = execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim();
    assert.equal(revision, process.env.JOURNEY_SHA);
    const stamp = { hash, children, revision, dataset: old.id };
    first ??= stamp;
    assert.deepEqual(stamp, first);
    assert.deepEqual(await db.order.findUnique({ where: { id: old.id } }), old);
    console.log(stage, JSON.stringify(stamp));
  }
  const load = await require('./l10n-load.cjs')(second, db, base);
  const { counter } = load;
  try {
    await checkpoint('start');
    await language(a, ja);
    const sku = 'tee-' + randomUUID();
    const draft = await ctx.newPage();
    let start;
    const item = await require('./create-shirt.cjs')(
      draft,
      base,
      sku,
      category,
      async () => {
        await load.block();
        start = Date.now();
      },
    );
    assert.equal(counter.calls, 0);
    await draft.close();
    console.log(
      'Draft returned and editor closed; product calls 0, ms',
      Date.now() - start,
    );
    await load.release('draft');
    const guest = await fresh();
    assert.equal(
      (await guest.request.get('/api/products/' + item.id)).status(),
      404,
    );
    const { run } = require('./translation-worker.cjs');
    await run(undefined, 'expand');
    const jobs = await db.translationTask.findMany({
      where: { batch: { not: load.batch } },
      distinct: ['batch'],
    });
    for (const job of jobs) await run(job.batch, 'loop');
    assert(counter.calls > 0, 'counter did not see the background worker');
    const shirt = await db.product.findUniqueOrThrow({
      where: { id: item.id },
      include: { variants: true },
    });
    assert.equal(shirt.status, 'DRAFT');
    assert.equal(await db.product.count({ where: { sku } }), 1);
    const completed = await db.translationTask.findMany({
      where: { productId: item.id },
    });
    assert(
      completed.length > 0 && completed.every(t => t.state === 'done'),
      JSON.stringify(completed.map(t => [t.field, t.state, t.error])),
    );
    console.log(
      'Product jobs finished after editor close',
      completed.length,
      'worker calls',
      counter.calls,
    );
    const initial = counter.calls;
    counter.disabled = true;
    for (const code of [ja, fr]) {
      if (code === fr) {
        await checkpoint('switch');
        await language(a, fr);
        const read = async () => {
          const c = await fresh();
          try {
            const response = await c.request.get('/locales/fr-FR/navigation');
            assert.equal(response.status(), 200);
            return await response.json();
          } finally {
            await c.close();
          }
        };
        const before = await read();
        assert.deepEqual(before, {
          ...sample(fr).navigation,
          language: require('../../public/locales/en-US/navigation.json')
            .language,
        });
        await language(a, fr, true);
        assert.deepEqual(await read(), { ...before, language: 'Langue' });
      }
      await product(a, code === ja ? [en, ja] : [fr], words);
      await discover(a, code, shirt, words[code]);
      const titles =
        code === fr
          ? ['Paiement reçu', 'Colis expédié', 'Montant remboursé']
          : ['支払い済み', '発送しました', '返金済み'];
      await notice(a, code, {
        'notice:paid': titles[0],
        'notice:shipped': titles[1],
        'notice:refund': titles[2],
      });
      await market(a, code, true);
      await policy(a, code);
      await market(a, code, false);
      const shop = (buyer, stock) =>
        require('./l10n-shop.cjs')({
          db,
          a,
          base,
          admin,
          fresh,
          shirt,
          code,
          titles,
          pack: sample(code, true),
          words: words[code],
          counter,
          expectedStock: stock,
          ...buyers[buyer],
        });
      const prior = counter.background;
      await shop(code, code === ja ? 8 : 6);
      assert.equal(counter.background, prior);
      if (code === ja) {
        counter.disabled = false;
        await load.block();
        await shop('loaded', 7);
        await load.release('purchase');
        counter.disabled = true;
      }
      assert.equal(counter.calls, initial);
    }
    await checkpoint('finish');
  } finally {
    await load.close();
  }
}
require('./admin-session.cjs')(db, base, journey)
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
    await require('../../src/lib/prisma').prisma.$disconnect();
  });
