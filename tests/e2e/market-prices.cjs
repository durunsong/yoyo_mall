const assert = require('node:assert/strict');
const adminSession = require('./admin-session.cjs');
module.exports = async (db, base, browser) => {
  const market = countryCode =>
    db.marketConfig.create({
      data: {
        countryCode,
        countryName: countryCode,
        currency: 'CNY',
        allowedCurrencies: ['CNY', 'USD'],
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: {
          create: { name: countryCode, code: countryCode, baseFee: 0 },
        },
      },
    });
  const cn = await market('CN'),
    other = await market('HK');
  const product = sku =>
    db.product.create({
      data: {
        name: sku,
        sku,
        slug: sku,
        status: 'PUBLISHED',
        price: 100,
        category: { create: { name: sku, slug: sku } },
        inventory: { create: { quantity: 3 } },
      },
    });
  const p = await product('PriceSolo'),
    family = await product('PriceFamily');
  const [oak, ash] = await Promise.all(
    ['Oak', 'Ash'].map((sku, i) =>
      db.productVariant.create({
        data: {
          sku,
          name: sku,
          price: 110 + i * 10,
          productId: family.id,
          inventory: { create: { quantity: 4 } },
        },
      }),
    ),
  );
  const rate = await db.rateVersion.create({
    data: {
      pair: 'CNY/USD',
      base: 'USD',
      target: 'CNY',
      revision: 1,
      rate: 7.2,
      precision: 2,
      source: 'test',
      startsAt: new Date(0),
      endsAt: new Date('2100-01-01'),
      rounding: 'HALF_UP',
      adjustment: 0,
      reversible: false,
      operator: 'test',
    },
  });
  const api = '/api/admin/market-prices';
  const guest = await browser.newContext({ baseURL: base });
  const read = async path => {
    const r = await guest.request.get(path);
    assert.equal(r.status(), 200);
    return (await r.json()).data;
  };
  const detail = async (item = p, market = cn, currency = 'CNY') =>
    (
      await read(
        `/api/products/${item.id}?marketId=${market.id}&currency=${currency}`,
      )
    ).marketPrices;
  const key = `product:${p.id}`;
  assert.equal((await guest.request.put(api, { data: {} })).status(), 401);
  assert.equal((await detail())[key].amount, '720.00');
  assert.equal((await detail(p, cn, 'USD'))[key].amount, '100.00');
  await adminSession(db, base, async ({ a, ctx }) => {
    const edit = async item => {
      await a.goto('/admin/products');
      const button = name => a.getByRole('button', { name, exact: true });
      await button('编辑商品 ' + item.name).press('Enter');
      const loaded = a.waitForResponse(
        r => r.url().includes(api) && r.request().method() === 'GET',
      );
      await button('市场定价').press('Enter');
      const response = await loaded;
      assert.equal(response.status(), 200);
      assert.ok((await response.json()).markets.some(m => m.id === cn.id));
      await a
        .getByRole('combobox', { name: '销售市场', exact: true })
        .selectOption(cn.id);
      await a.getByText('CNY 720.00 · 汇率换算', { exact: true }).waitFor();
    };
    const save = async (value, expected) => {
      await a.getByLabel('指定售价', { exact: true }).fill(value);
      const saved = a.waitForResponse(
        r => r.url().includes(api) && r.request().method() === 'PUT',
      );
      await a
        .getByRole('button', { name: '保存市场价', exact: true })
        .press('Enter');
      assert.equal((await saved).status(), 200);
      await a.getByText(expected, { exact: true }).waitFor();
    };
    await edit(p);
    await save('699', 'CNY 699.00 · 指定价');
    assert.equal((await detail())[key].amount, '699.00');
    assert.equal(
      (
        await read(
          `/api/products?search=PriceSolo&marketId=${cn.id}&currency=CNY`,
        )
      )[0].marketPrices[key].amount,
      '699.00',
    );
    await save('', 'CNY 720.00 · 汇率换算');
    await edit(family);
    await save('600', 'CNY 600.00 · 指定价');
    const options = await detail(family);
    assert.equal(options[`variant:${oak.id}`].amount, '792.00');
    assert.equal(options[`variant:${ash.id}`].amount, '864.00');
    for (const [sku, value] of [
      [oak, '765'],
      [ash, '850'],
    ]) {
      await a
        .getByRole('combobox', { name: '售卖单元', exact: true })
        .selectOption(`variant:${sku.id}`);
      await a.getByLabel('指定划线价', { exact: true }).fill('899');
      await save(value, `CNY ${value}.00 · 指定价`);
      const q = (await detail(family))[`variant:${sku.id}`];
      assert.equal(q.amount, value + '.00');
      assert.equal(q.compareAmount, '899.00');
      assert.equal(q.source, 'override');
    }
    const data = {
      productId: p.id,
      unit: key,
      marketId: cn.id,
      currency: 'CNY',
      revision: 2,
      enabled: true,
      price: '690',
      comparePrice: null,
    };
    const put = async changes =>
      (await ctx.request.put(api, { data: { ...data, ...changes } })).status();
    for (const bad of [
      { price: '690.001' },
      { comparePrice: '690' },
      { comparePrice: '689' },
      { compareCurrency: 'USD' },
      { unit: `variant:${ash.id}` },
      { currency: 'JPY' },
    ])
      assert.equal(await put(bad), 400);
    assert.equal(await put({ revision: 0 }), 409);
    const second = { marketId: other.id, revision: 0, price: '555' };
    assert.deepEqual(await Promise.all([put({}), put(second)]), [200, 200]);
    assert.equal(await put(second), 200);
    assert.deepEqual(
      (
        await Promise.all([
          put({ revision: 3, enabled: false }),
          put({ revision: 3, price: '670' }),
        ])
      ).sort(),
      [200, 409],
    );
    assert.equal(await put({ revision: 4, enabled: false }), 200);
    assert.equal((await detail())[key].reason, 'NOT_FOR_SALE');
    assert.equal((await detail(p, other))[key].amount, '555.00');
    assert.equal(await put({ revision: 5, price: null }), 200);
    await db.rateVersion.update({
      where: { id: rate.id },
      data: { endsAt: new Date(1) },
    });
    const expired = (await detail())[key];
    assert.equal(expired.reason, 'EXPIRED');
    assert.equal(expired.amount, undefined);
    assert.equal((await detail(family))[`variant:${ash.id}`].amount, '850.00');
    assert.equal((await detail(p, cn, 'EUR'))[key].sellable, false);
    const old = await read('/api/products/' + p.id);
    assert.equal(Number(old.price), 100);
    assert.equal(old.currency, 'USD');
    assert.equal(old.availableQuantity, 3);
    assert.equal(await db.marketPrice.count(), 5);
  });
  await guest.close();
  await db.marketConfig.updateMany({
    where: { id: { in: [cn.id, other.id] } },
    data: { salesEnabled: false },
  });
  console.log(
    'PASS market prices: 699 → 720 → expired; independent SKU prices, comparison, conflict, replay, denial, original stock',
  );
};
