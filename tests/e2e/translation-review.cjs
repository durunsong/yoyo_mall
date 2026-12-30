const assert = require('node:assert/strict');
module.exports = async (db, a, page) => {
  const origin = new URL(a.url()).origin;
  const api = a.context().request;
  const product = await db.product.create({
    data: {
      name: '茶具',
      description: '陶瓷',
      shortDesc: '春季',
      sku: 'review-teapot',
      slug: 'review-teapot',
      price: 12,
      status: 'PUBLISHED',
      category: { create: { name: '茶具', slug: 'review-teapot' } },
      inventory: { create: { quantity: 7 } },
    },
  });
  const resource = 'product:' + product.id;
  const endpoint = '/api/admin/translations?locale=en-US';
  const review = '/api/admin/translations/review';
  const scan = async () => (await (await api.get(endpoint)).json()).rows;
  const get = async (res, field) =>
    (await scan()).find(r => r.resource === res && r.field === field);
  async function draft(res, field, text) {
    const r = await get(res, field);
    assert(r, `${res} ${field}`);
    const response = await api.post(endpoint, {
      data: { action: 'draft', key: r.key, revision: r.revision, text },
    });
    assert.equal(response.status(), 200);
    return get(res, field);
  }
  const name = await draft(resource, 'name', 'Jade Teapot');
  const desc = await draft(resource, 'description', 'Rejected porcelain');
  const short = await draft(resource, 'shortDesc', 'Spring tea');
  const change = async (action, rows) => {
    const r = await api.post(review, {
      data: {
        locale: 'en-US',
        action,
        fields: rows.map(({ key, revision }) => ({ key, revision })),
      },
    });
    assert.equal(r.status(), 200);
    return (await r.json()).results.map(i => i.error ?? 'ok');
  };
  assert.deepEqual(await change('reject', [desc]), ['ok']);
  await db.product.update({
    where: { id: product.id },
    data: { shortDesc: '秋季' },
  });
  assert.deepEqual(
    await change('approve', [await get(resource, 'description'), short]),
    ['REVIEW', 'STALE'],
  );
  assert.deepEqual(await change('publish', [name]), ['REVIEW']);
  const { user } = await (await api.get('/api/auth/session')).json();
  const setLocale = async locale =>
    a.context().addCookies(
      ['locale', `locale-${user.id}`].map(name => ({
        name,
        url: origin,
        value: locale,
      })),
    );
  const order = await db.order.create({
    data: {
      orderNumber: 'translation-review-sample',
      userId: user.id,
      subtotal: 12,
      totalAmount: 12,
      transactionLocale: 'zh-CN',
      items: {
        create: {
          productId: product.id,
          quantity: 1,
          unitPrice: 12,
          totalPrice: 12,
          productSnapshot: { name: '茶具', currency: 'USD' },
        },
      },
    },
    include: { items: true },
  });
  await setLocale('en-US');
  await db.marketConfig.upsert({
    where: { countryCode: 'GB' },
    update: {},
    create: {
      countryCode: 'GB',
      countryName: 'Britain',
      currency: 'USD',
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 60,
      shippingZones: {
        create: { name: 'Local', code: 'gb-review', baseFee: 0 },
      },
    },
  });
  const banners = [
    {
      id: 'review',
      altText: '茶季',
      imageUrl: '/icons/web-logo.svg',
      linkUrl: null,
      sortOrder: 0,
      translations: {
        'zh-CN': { altText: '茶季', buttonText: '选购' },
        'en-US': { altText: 'Old hero', buttonText: 'Explore' },
      },
    },
  ];
  const release = await db.homeRelease.create({
    data: {
      scope: 'GB',
      startsAt: new Date(Date.now() - 1000),
      endsAt: new Date(Date.now() + 600000),
      publishedAt: new Date(),
      editedBy: user.id,
      publishedBy: user.id,
      banners,
      modules: [
        { id: 'carousel', type: 'banner', enabled: true, order: 1, config: {} },
      ],
    },
  });
  const hero = `hero:${release.id}:review`;
  const alt = await draft(hero, 'altText', 'Jade collection');
  await draft(hero, 'buttonText', 'Unapproved button');
  await db.serviceRelease.create({
    data: {
      scope: 'GB',
      locale: 'zh-CN',
      slug: 'terms',
      approved: ['服务条款'],
      publishedVersion: 1,
    },
  });
  const policy = await draft('policy:GB:terms', '0', 'Unapproved terms');
  assert.deepEqual(await change('approve', [policy]), ['POLICY']);
  const preview = async locale => {
    const response = await api.post('/api/admin/home-config/preview', {
      data: { id: release.id, revision: 1, country: 'GB', locale },
    });
    assert.equal(response.status(), 200);
    return (await response.json()).data.heroes[0];
  };
  assert.equal((await preview('en-US')).title, 'Old hero');
  const search = async term =>
    (
      await (
        await page.request.get('/api/products', { params: { search: term } })
      ).json()
    ).data.map(p => p.id);
  await page.context().addCookies([
    { name: 'locale', value: 'en-US', url: origin },
    { name: 'shopping', value: 'GB.USD', url: origin },
  ]);
  assert.deepEqual(await search('Jade Teapot'), []);
  assert(
    [401, 403].includes(
      (await page.request.post(review, { data: {} })).status(),
    ),
  );
  const open = async () => {
    await a.goto('/admin/translations');
    await a
      .getByText(/Matching fields|筛选结果/)
      .first()
      .waitFor();
    await a
      .locator('summary:visible')
      .filter({ hasText: /Preview and review|预览与审核/ })
      .click();
  };
  const section = row => a.locator(`details[open] [data-review="${row.key}"]`);
  const select = async row => {
    await section(row).getByRole('checkbox').press('Space');
  };
  const act = async label => {
    const response = a.waitForResponse(
      r => r.url().endsWith(review) && r.request().method() === 'POST',
    );
    await a.getByRole('button', { name: label }).press('Enter');
    return (await (await response).json()).results;
  };
  await a.setViewportSize({ width: 1280, height: 850 });
  await open();
  await section(alt).getByText('Jade collection', { exact: true }).waitFor();
  await section(alt).getByText('Old hero', { exact: true }).waitFor();
  await select(name);
  await select(alt);
  await select(short);
  const result = await act(/Approve selected/);
  assert.equal(result.filter(i => !i.error).length, 2);
  assert.equal(result.find(i => i.key === short.key).error, 'STALE');
  await a.getByText(/Processed 2, failed 1/).waitFor();
  await section(name)
    .getByText(/Candidate · approved/)
    .waitFor();
  assert.equal((await preview('en-US')).title, 'Old hero');
  await select(name);
  await select(alt);
  assert((await act(/Publish selected/)).every(i => !i.error));
  assert.deepEqual(await search('Jade Teapot'), [product.id]);
  await page.goto('/products?search=Jade%20Teapot');
  await page
    .locator('main')
    .getByText('Jade Teapot', { exact: true })
    .first()
    .waitFor();
  assert.equal((await preview('en-US')).title, 'Jade collection');
  assert.equal((await preview('en-US')).buttonText, 'Explore');
  assert.equal((await preview('zh-CN')).title, '茶季');
  assert.equal(
    (await (await page.request.get('/api/home-banners')).json()).data[0]
      .altText,
    'Jade collection',
  );
  assert.deepEqual(
    (await db.homeRelease.findUniqueOrThrow({ where: { id: release.id } }))
      .banners,
    banners,
  );
  assert.equal((await get(hero, 'altText')).status, 'published');
  const revised = await draft(resource, 'name', 'Amber Teapot');
  assert.deepEqual(await change('approve', [revised]), ['ok']);
  assert.deepEqual(await change('publish', [await get(resource, 'name')]), [
    'ok',
  ]);
  assert.deepEqual(await search('Amber Teapot'), [product.id]);
  await setLocale('zh-CN');
  await a.setViewportSize({ width: 390, height: 844 });
  await open();
  await section(name).getByRole('button', { name: '版本记录' }).click();
  const history = async () =>
    (await api.get(`${review}?key=${name.key}`)).json();
  const prior = (await history()).find(
    h => h.action === 'publish' && h.text === 'Jade Teapot',
  );
  assert.equal(prior.operator, user.id);
  assert(
    (await act(new RegExp('恢复为新版本 #' + prior.id + '$'))).every(
      i => !i.error,
    ),
  );
  assert.deepEqual(await search('Jade Teapot'), [product.id]);
  assert.deepEqual(await search('Amber Teapot'), []);
  const latest = (await history())[0];
  assert.equal(latest.restoredFrom, prior.id);
  assert(latest.id > prior.id);
  assert.equal((await get(resource, 'name')).status, 'published');
  assert.equal((await get(resource, 'description')).review, 'rejected');
  assert.deepEqual(
    await db.order.findUnique({
      where: { id: order.id },
      include: { items: true },
    }),
    order,
  );
  const pageVersion = {
    author: user.id,
    version: 1,
    title: 'Original',
    body: 'Body',
    alt: '',
    image: '',
    header: true,
    footer: false,
    order: 1,
  };
  const savePage = (locale, title) =>
    db.storePage.create({
      data: {
        scope: 'store',
        slug: 'tea-club',
        locale,
        published: 1,
        versions: { create: { ...pageVersion, title } },
      },
    });
  const source = await savePage('zh-CN', '茶友会');
  const target = await savePage('en-US', 'Club');
  const ref = 'page:' + source.id;
  const title = await draft(ref, 'title', 'Tea Club');
  assert.deepEqual(await change('approve', [title]), ['ok']);
  assert.deepEqual(await change('publish', [await get(ref, 'title')]), ['ok']);
  assert.equal(
    (
      await db.storePageVersion.findFirstOrThrow({
        where: { pageId: target.id, version: 2 },
      })
    ).title,
    'Tea Club',
  );
  await db.storePage.update({
    where: { id: target.id },
    data: {
      revision: 3,
      versions: {
        create: { ...pageVersion, version: 3, body: 'Keep private' },
      },
    },
  });
  const blocked = await draft(ref, 'title', 'Tea Club II');
  assert.deepEqual(await change('approve', [blocked]), ['ok']);
  assert.deepEqual(await change('publish', [await get(ref, 'title')]), [
    'PAGE',
  ]);
  assert.equal(
    (await db.storePage.findUniqueOrThrow({ where: { id: target.id } }))
      .published,
    2,
  );
  await db.searchPromptConfig.upsert({
    where: { id: 'global' },
    update: { config: { en: '', zh: '茶器', items: [] } },
    create: {
      id: 'global',
      revision: 1,
      config: { en: '', zh: '茶器', items: [] },
    },
  });
  const prompt = await draft('search:global', 'placeholder', 'Tea ware');
  assert.deepEqual(await change('approve', [prompt]), ['ok']);
  assert.deepEqual(
    await change('publish', [await get('search:global', 'placeholder')]),
    ['ok'],
  );
  assert.equal(
    (await (await api.get('/api/admin/search-prompts')).json()).config.en,
    'Tea ware',
  );
  assert(
    await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  console.log(
    'Translation review: rejected, stale, partial batch, keyboard, bilingual GB snapshot, isolated controls, live search, policy denial, mobile restore as a new version OK',
  );
};
