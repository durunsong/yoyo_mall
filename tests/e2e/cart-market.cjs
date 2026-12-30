const assert = require('node:assert/strict');
module.exports = async (db, ctx, page, peer, email) => {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const product = await db.product.create({
    data: {
      name: 'Canvas',
      sku: 'canvas',
      slug: 'canvas',
      status: 'PUBLISHED',
      price: 100,
      category: { create: { name: 'Canvas', slug: 'canvas' } },
      variants: {
        create: ['Clay', 'Dusk'].map(name => ({
          sku: name,
          name,
          price: 12,
          inventory: { create: { quantity: 6 } },
        })),
      },
    },
    include: { variants: { orderBy: { name: 'asc' } } },
  });
  for (const countryCode of ['US', 'DE']) {
    const market = await db.marketConfig.create({
      data: {
        countryName: countryCode,
        countryCode,
        currency: countryCode === 'US' ? 'USD' : 'EUR',
        allowedCurrencies: countryCode === 'US' ? ['USD', 'EUR'] : ['EUR'],
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 60,
        shippingZones: {
          create: { code: countryCode, name: 'Local', baseFee: 0 },
        },
      },
    });
    for (const v of product.variants)
      await db.marketPrice.create({
        data: {
          marketId: market.id,
          unit: `variant:${v.id}`,
          currency: 'EUR',
          price: v.name === 'Clay' ? 8 : 11,
          enabled: countryCode === 'US' || v.name === 'Clay',
          revision: 1,
          operator: 'fixture',
        },
      });
    if (countryCode === 'US')
      await db.coupon.create({
        data: {
          name: 'Euro',
          code: 'EURO',
          marketId: market.id,
          currency: 'EUR',
          type: 'FIXED_AMOUNT',
          value: 2,
          minimumAmount: 19,
        },
      });
  }
  await db.coupon.create({
    data: {
      name: 'Original',
      code: 'BASE',
      type: 'FIXED_AMOUNT',
      value: 5,
      minimumAmount: 24,
    },
  });
  const endpoint = '/api/shopping-preferences';
  const read = async () => (await ctx.request.get(endpoint)).json();
  const initial = await read();
  const us = initial.markets.find(m => m.country === 'US');
  const selected = await ctx.request.put(endpoint, {
    data: {
      owner: user.id,
      previous: initial.previous,
      country: 'US',
      currency: 'USD',
      locale: 'en-US',
      revision: us.revision,
    },
  });
  assert.equal(selected.status(), 200);
  for (const v of product.variants) {
    assert.equal(
      (
        await ctx.request.post('/api/cart', {
          data: { productId: product.id, variantId: v.id, quantity: 1 },
        })
      ).ok(),
      true,
    );
  }
  const main = page.getByRole('main');
  const button = (el, name) => el.getByRole('button', { name, exact: true });
  const modal = page.getByRole('dialog', { name: 'Shopping preferences' });
  const open = el => button(el, 'Shopping preferences').press('Enter');
  const coupon = async code => {
    await main.getByLabel('Coupon Code', { exact: true }).fill(code);
    await button(main, 'Apply').click();
    await button(main, 'Remove coupon').waitFor();
  };
  const preview = async () => {
    await button(modal, 'Confirm preferences').press('Enter');
    await modal.getByText('Review cart prices').waitFor();
  };
  const accept = () => button(modal, 'Apply new prices').click();
  await page.goto('/cart');
  await peer.goto('/cart');
  await main.getByText('$24.00', { exact: true }).first().waitFor();
  await coupon('BASE');
  await page.getByRole('button', { name: 'Open cart' }).first().click();
  const drawer = page.getByRole('dialog', { name: /Shopping Cart/ });
  await open(drawer);
  await modal.getByLabel('Ship to').selectOption('DE');
  await preview();
  assert.match(await modal.innerText(), /Dusk.*Unavailable/s);
  await button(modal, 'Cancel').click();
  await modal.waitFor({ state: 'detached' });
  await drawer.press('Escape');
  await drawer.waitFor({ state: 'detached' });
  assert.equal((await read()).previous, 'US.USD');
  await button(main, 'Remove coupon').waitFor();
  await open(main);
  await modal.getByLabel('Transaction currency').selectOption('EUR');
  await preview();
  await modal.getByText(/BASE.*no longer applies/).waitFor();
  await button(modal, 'Cancel').click();
  assert.equal((await read()).previous, 'US.USD');
  await open(main);
  await modal.getByLabel('Transaction currency').selectOption('EUR');
  await page.route(
    '**/api/shopping-preferences',
    r => r.abort('internetdisconnected'),
    { times: 1 },
  );
  await button(modal, 'Confirm preferences').click();
  await modal.getByRole('alert').waitFor();
  assert.equal((await read()).previous, 'US.USD');
  await preview();
  const peerMain = peer.getByRole('main');
  await button(peerMain, 'Increase quantity').first().click();
  await peerMain.getByText('$36.00', { exact: true }).first().waitFor();
  await accept();
  await modal.getByText(/changed.*review again/i).waitFor();
  assert.equal((await read()).previous, 'US.USD');
  await preview();
  await accept();
  await modal.waitFor({ state: 'hidden' });
  await main.getByLabel('Coupon Code', { exact: true }).waitFor();
  const saved = await read();
  assert.equal(saved.previous, 'US.EUR');
  const cart = (await (await ctx.request.get('/api/cart')).json()).data;
  assert.equal(cart.summary.totalItems, 3);
  assert.equal(
    cart.summary.subtotal,
    cart.items.reduce(
      (s, i) => s + (i.variant.name === 'Clay' ? 8 : 11) * i.quantity,
      0,
    ),
  );
  for (const el of [main, peerMain])
    await el
      .getByText(`€${cart.summary.subtotal}.00`, { exact: true })
      .first()
      .waitFor();
  await coupon('EURO');
  await page.getByRole('button', { name: 'Open cart' }).first().click();
  await open(drawer);
  await modal.getByLabel('Ship to').selectOption('DE');
  await preview();
  await accept();
  await drawer.getByText('Unavailable', { exact: true }).waitFor();
  assert.equal(await drawer.locator('[href="/checkout"]').count(), 0);
  await modal.waitFor({ state: 'detached' });
  await drawer.press('Escape');
  await drawer.waitFor({ state: 'detached' });
  await main.getByText('Unavailable', { exact: true }).waitFor();
  assert.equal((await read()).previous, 'DE.EUR');
  await page.goto('/checkout');
  await main
    .getByRole('alert')
    .getByText(/unavailable in this market/)
    .waitFor();
  assert.equal(await db.cartItem.count({ where: { userId: user.id } }), 2);
  assert.equal(await db.couponRedemption.count(), 0);
  assert.equal(
    await db.inventory.count({
      where: {
        variantId: { in: product.variants.map(v => v.id) },
        reservedQuantity: { gt: 0 },
      },
    }),
    0,
  );
  console.log(
    'Cart prices: drawer cancel, currency cancel, offline, peer edit, stale rejection, coupon replacement, denied SKU retained, checkout blocked',
  );
};
