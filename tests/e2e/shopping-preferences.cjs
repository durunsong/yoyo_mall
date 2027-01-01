const { openSearch } = require('./storefront-search.cjs');
const assert = require('node:assert/strict');
module.exports = async (db, base, browser, login) => {
  const defaults = { defaultCountry: 'US', defaultLanguage: 'en-US' };
  await db.systemSettings.upsert({
    where: { id: 'global' },
    create: defaults,
    update: defaults,
  });
  const us = await db.marketConfig.update({
    where: { countryCode: 'US' },
    data: { allowedCurrencies: ['USD', 'EUR'] },
  });
  const de = await db.marketConfig.create({
    data: {
      countryCode: 'DE',
      countryName: 'Germany',
      currency: 'EUR',
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 300,
      shippingZones: {
        create: { code: 'test-de', name: 'Germany', baseFee: 0 },
      },
    },
  });
  const p = await db.product.create({
    data: {
      sku: 'Slate',
      name: 'Slate',
      price: 10,
      slug: 'slate',
      status: 'PUBLISHED',
      category: { create: { name: 'Office', slug: 'office' } },
      variants: {
        create: {
          sku: 'Slate-A',
          name: 'Sky',
          price: 15,
          inventory: { create: { quantity: 5 } },
        },
      },
    },
    include: { variants: true },
  });
  const visitor = await browser.newContext({ baseURL: base, locale: 'zh-CN' });
  const firstPage = await visitor.request.get('/products', {
    headers: { 'Accept-Language': 'zh-CN' },
  });
  assert.match(await firstPage.text(), /<html[^>]*lang="zh-CN"/);
  const explicit = await visitor.request.get('/en-US', {
    headers: { 'Accept-Language': 'zh-CN' },
  });
  assert.match(await explicit.text(), /<html[^>]*lang="en-US"/);
  const recommendation = await (
    await visitor.request.get('/api/shopping-preferences')
  ).json();
  assert.equal(recommendation.country, 'US');
  assert.equal(recommendation.confirmed, false);
  await visitor.close();
  const ctx = await browser.newContext({ baseURL: base, locale: 'en-US' });
  ctx.setDefaultTimeout(8000);
  await ctx.route('**/*', r =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  const page = await ctx.newPage();
  const endpoint = '/api/shopping-preferences';
  const read = async () => {
    const response = await ctx.request.get(endpoint);
    assert.equal(response.status(), 200);
    return response.json();
  };
  const button = name =>
    page.getByRole('button', { name, exact: true, disabled: false }).first();
  const select = name => page.getByRole('combobox', { name, exact: true });
  const open = async (zh = false) => {
    await button(zh ? '购物偏好' : 'Shopping preferences').press('Enter');
    await select(zh ? '配送至' : 'Ship to').waitFor();
  };
  const save = async (zh = false) => {
    const finished = page.waitForResponse(
      r => r.url().endsWith(endpoint) && r.request().method() === 'PUT',
    );
    await button(zh ? '确认偏好' : 'Confirm preferences').press('Enter');
    const response = await finished;
    assert.equal(response.status(), 200);
    await page
      .getByRole('dialog', { name: /Shopping preferences|购物偏好/ })
      .waitFor({ state: 'detached' });
  };
  try {
    await page.goto('/zh-CN');
    await page.locator('html[lang=zh-CN]').waitFor();
    await page.goto('/en-US');
    await page.locator('header a[href="/en-US/products"]:visible').first().press('Enter');
    await page.waitForURL(base + '/en-US/products');
    const list = '/products?category=office&search=Slate';
    const field = await openSearch(page);
    await field.fill('Slate');
    await field.press('Enter');
    await page.waitForURL(base + '/en-US/products?search=Slate');
    await page
      .locator(`main a[href="/en-US/products/${p.slug}"]`)
      .first()
      .press('Enter');
    await page.getByRole('button', { name: /Sky/ }).first().press('Enter');
    const link = page.url();
    assert.equal(link,base + `/en-US/products/slate?variant=${p.variants[0].id}`);
    await button('Add to Cart').press('Enter');
    await page.locator('#header-cart-target').click();
    await page
      .getByRole('dialog')
      .getByText(/Slate.*Sky/)
      .first()
      .waitFor();
    await page.keyboard.press('Escape');
    await open();
    assert.equal(await select('Ship to').inputValue(), 'US');
    await select('Language').selectOption('zh-CN');
    await save();
    await page.locator('html[lang=zh-CN]').waitFor();
    await page.reload();
    await page.locator('html[lang=zh-CN]').waitFor();
    await page
      .getByRole('button', { name: /Sky/, pressed: true })
      .first()
      .waitFor();
    assert.equal(
      (
        await page.evaluate(() =>
          JSON.parse(localStorage.getItem('yoyo:guest')),
        )
      ).items[0].variantId,
      p.variants[0].id,
    );
    await page.locator('button[aria-label="打开购物车"]').filter({ hasText: '1' }).first().waitFor({ state: 'attached' });
    const selected = page.url();
    assert.equal(selected,link.replace('/en-US/', '/zh-CN/'));
    const other = await ctx.newPage();
    const shared = await other.goto(link);
    assert.match(await shared.text(),/<html[^>]*lang="en-US"/);
    await other.getByRole('button',{name:/Sky/,pressed:true}).first().waitFor();
    await other.goto('/en-US/categories/office');
    await other.locator('main a[href="/en-US/products/slate"]').first().waitFor();
    assert.equal((await read()).previous,'US.USD');
    assert.equal((await ctx.cookies()).find(c=>c.name==='locale').value,'zh-CN');
    assert.equal(await other.evaluate(()=>JSON.parse(localStorage.getItem('yoyo:guest')).items[0].variantId),p.variants[0].id);
    await other.close();
    await open(true);
    await select('配送至').selectOption('DE');
    assert.deepEqual(
      await select('交易币种').locator('option').allTextContents(),
      ['EUR'],
    );
    await button('确认偏好').press('Enter');
    await page.getByText('购物车重新计价', { exact: true }).waitFor();
    await page.getByText('不可售', { exact: false }).first().waitFor();
    await button('取消').press('Enter');
    assert.equal((await read()).country, 'US');
    // Same-market guest repricing: no EUR price, but the exact variant must stay removable.
    await page.getByRole('dialog', { name: '购物偏好' }).waitFor({ state: 'detached' });
    await open(true);
    await select('交易币种').selectOption('EUR');
    await button('确认偏好').press('Enter');
    await page.getByText('购物车重新计价', { exact: true }).waitFor();
    await button('应用新价格').press('Enter');
    await page.getByRole('dialog', { name: '购物偏好' }).waitFor({ state: 'detached' });
    assert.equal((await read()).previous, 'US.EUR');
    await page.goto('/cart');
    await page.getByRole('main').getByText('商品已失效', { exact: true }).waitFor();
    const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('yoyo:guest')));
    assert.equal(draft.items[0].variantId, p.variants[0].id);
    assert.equal(draft.items[0].quantity, 1);
    await page
      .getByRole('main')
      .getByRole('button', { name: /移除|删除/ })
      .first()
      .click();
    await page.waitForFunction(() => !localStorage.getItem('yoyo:guest'));
    await page.goto(list);
    await open(true);
    await select('交易币种').selectOption('EUR');
    await save(true);
    await page.reload();
    assert.equal(page.url(), base + list);
    await page.locator('html[lang=zh-CN]').waitFor();
    const guest = await read();
    assert.equal(guest.currency, 'EUR');
    assert.equal(guest.country, 'US');
    assert.equal(guest.confirmed, true);
    await open(true);
    await select('交易币种').selectOption('USD');
    await button('取消').press('Enter');
    assert.equal((await read()).currency, 'EUR');
    const change = {
      owner: guest.owner,
      previous: guest.previous,
      locale: 'zh-CN',
      country: 'US',
      currency: 'JPY',
      revision: us.salesRevision,
    };
    assert.equal(
      (await ctx.request.put(endpoint, { data: change })).status(),
      400,
    );
    assert.equal((await read()).currency, 'EUR');
    await page.setViewportSize({ width: 390, height: 844 });
    await button('菜单').press('Enter');
    await open(true);
    await select('配送至').selectOption('DE');
    await save(true);
    assert.equal((await read()).country, 'DE');
    await db.marketConfig.update({
      where: { id: de.id },
      data: { salesEnabled: false },
    });
    assert.equal((await read()).invalid, true);
    assert.equal(
      (
        await ctx.request.put(endpoint, {
          data: {
            ...change,
            previous: 'DE.EUR',
            country: 'DE',
            currency: 'EUR',
            revision: de.salesRevision,
          },
        })
      ).status(),
      409,
    );
    assert.equal((await read()).previous, 'DE.EUR');
    await page.reload();
    await button('菜单').press('Enter');
    await open(true);
    await select('配送至').selectOption('US');
    await select('语言').selectOption('en-US');
    await save(true);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/en-US');
    await login(page, ctx);
    await page.goto(list);
    const first = await read();
    assert.ok(first.owner);
    assert.equal(first.confirmed, false);
    const address = await db.address.create({
      data: {
        userId: first.owner,
        firstName: 'Fixture',
        lastName: 'Test',
        addressLine1: '1 Sample',
        city: 'Test',
        state: 'CA',
        postalCode: '90001',
        country: 'US',
        isDefault: true,
      },
    });
    const peer = await ctx.newPage();
    await peer.goto(list);
    await open();
    await select('Transaction currency').selectOption('EUR');
    await save();
    await peer
      .getByRole('button', { name: 'Shopping preferences', exact: true })
      .getByText(/US.*EUR/)
      .waitFor();
    const previous = await read();
    assert.equal(previous.currency, 'EUR');
    await page
      .getByRole('button', { name: /Shipping Test/ })
      .first()
      .click();
    assert.deepEqual(
      await db.address.findUnique({ where: { id: address.id } }),
      address,
    );
    await db.cartItem.create({
      data: {
        userId: first.owner,
        productId: p.id,
        variantId: p.variants[0].id,
      },
    });
    const blocked = await ctx.request.put(endpoint, {
      data: {
        ...change,
        owner: first.owner,
        previous: previous.previous,
        currency: 'USD',
      },
    });
    assert.equal(blocked.status(), 409);
    assert.equal((await blocked.json()).error, 'CART_REVIEW');
    const logout = page.waitForResponse(
      r =>
        r.url().endsWith('/api/auth/signout') &&
        r.request().method() === 'POST',
    );
    await page.getByRole('menuitem', { name: 'Logout' }).click();
    assert.equal((await logout).ok(), true);
    await page.waitForURL(base + '/en-US', { waitUntil: 'load' });
    await peer
      .getByRole('button', { name: 'Login', exact: true })
      .first()
      .waitFor();
    await peer
      .getByRole('button', { name: 'Shopping preferences', exact: true })
      .getByText(/US.*USD/)
      .waitFor();
    await button('Login').waitFor();
    assert.equal(new URL(page.url()).origin, base);
    assert.equal((await read()).currency, 'USD');
    await login(page, ctx);
    const second = await read();
    assert.notEqual(first.owner, second.owner);
    assert.equal(second.confirmed, false);
    assert.equal(
      (
        await ctx.request.put(endpoint, {
          data: {
            ...change,
            owner: first.owner,
            previous: previous.previous,
            currency: 'EUR',
          },
        })
      ).status(),
      409,
    );
    assert.equal((await read()).currency, 'USD');
    assert.equal(
      await db.address.count({
        where: { userId: second.owner },
      }),
      0,
    );
    console.log(
      'PASS shopping preferences: locale, SKU, guest cart, filter, blocked change, currency-only, cancel, stale market, mobile, tab and account isolation',
    );
  } finally {
    await ctx.close();
  }
};
