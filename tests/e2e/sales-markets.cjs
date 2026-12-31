const assert = require('node:assert/strict');
const { preview, policy } = require('./market-activation.cjs');
module.exports = async function salesMarkets(
  prisma,
  staff,
  buyer,
  orderId,
  productId,
) {
  const url = '/api/admin/sales-markets';
  const read = async () => {
    const response = await staff.request.get(url);
    assert.equal(response.status(), 200);
    return response.json();
  };
  const put = async (data, status = 200, page = staff) => {
    const res = await page.request.put(url, { data });
    assert.equal(res.status(), status, `${data.action}: ${res.status()}`);
  };
  const create = {
    action: 'create',
    countryCode: 'us',
    countryName: 'Duplicate',
    currency: 'USD',
  };
  await put(create, 400);
  await put(create, 403, buyer);
  const { markets } = await read();
  const us = markets.find(m => m.countryCode === 'US');
  assert.deepEqual(us.live.currencies, ['USD']);
  const draft = { id: us.id, revision: us.salesRevision, action: 'draft' };
  await put({ ...draft, options: { ...us.live, preferred: 'EUR' } }, 400);
  await put(
    { ...draft, options: { ...us.live, currencies: ['USD', 'XYZ'] } },
    400,
  );
  assert.equal((await buyer.request.get(url)).status(), 403);
  const current = async code =>
    (await read()).markets.find(m => m.countryCode === code);
  await put({
    ...create,
    countryCode: 'DE',
    countryName: 'Test Germany',
    currency: 'EUR',
  });
  const de = await current('DE');
  assert.equal(de.active, false);
  const version = m => ({ id: m.id, revision: m.salesRevision });
  const publish = async (m, status) =>
    put({ ...version(m), action: 'publish' }, status);
  await put({ ...version(de), action: 'draft', options: de.live });
  await publish(de, 409);
  await publish(await current('DE'), 400);
  assert.equal((await current('DE')).active, false);
  await prisma.marketConfig.update({
    where: { id: de.id },
    data: {
      taxRate: 0,
      dutyRate: 0,
      insuranceRate: 0,
      quoteTtlSeconds: 300,
      shippingZones: {
        create: { name: 'Berlin route', code: 'DE-01', baseFee: 0 },
      },
    },
  });
  await put({ ...draft, options: { ...us.live, currencies: ['USD', 'EUR'] } });
  await publish(await current('US'), 400);
  assert.deepEqual((await current('US')).live, us.live);
  await put(
    {
      ...version(await current('US')),
      action: 'zone',
      zoneId: (await current('DE')).zones[0].id,
      enabled: false,
    },
    400,
  );
  const settings = '/api/admin/settings';
  const reporting = async () => {
    const r = await staff.request.get('/api/admin/analytics');
    assert.equal(r.status(), 200);
    const order = (await r.json()).data.latestOrders.find(
      o => o.id === orderId,
    );
    assert.deepEqual([order.currency, Number(order.totalAmount)], ['USD', 114]);
  };
  await reporting();
  const product = () =>
    prisma.product.findUniqueOrThrow({
      where: { id: productId },
      select: { currency: true, price: true, categoryId: true },
    });
  const before = await product();
  assert.equal(
    (
      await buyer.request.put(settings, { data: { defaultCurrency: 'GBP' } })
    ).status(),
    403,
  );
  await staff.goto('/admin/settings');
  await staff.locator('#defaultCurrency').click();
  await staff.getByRole('option', { name: /英镑/ }).click();
  const save = staff.waitForResponse(
    r => r.url().endsWith(settings) && r.request().method() === 'PUT',
  );
  await staff
    .getByRole('button', { name: '保存设置', exact: true })
    .press('Enter');
  assert.equal((await save).status(), 200);
  const audit = await prisma.marketChange.findMany({
    where: { action: 'baseCurrency' },
  });
  assert.equal(audit.length, 1);
  assert.equal(audit[0].details.to, 'GBP');
  assert.equal(
    (await prisma.user.findUniqueOrThrow({ where: { id: audit[0].operator } }))
      .role,
    'ADMIN',
  );
  assert.deepEqual(await product(), before);
  await reporting();
  const region = staff.locator('section[aria-labelledby="market-heading"]');
  const button = name => region.getByRole('button', { name, exact: true });
  const write = async control => {
    const done = staff.waitForResponse(
      r => r.url().endsWith(url) && r.request().method() === 'PUT',
    );
    await control.press('Enter');
    assert.equal((await done).status(), 200);
    await region
      .getByRole('status')
      .filter({ hasText: /设置已更新|settings updated/ })
      .waitFor();
  };
  await region.getByLabel('选择市场').selectOption('US');
  await region.getByRole('checkbox', { name: 'EUR' }).uncheck();
  await write(button('保存市场草稿'));
  assert((await preview(staff, button, '预览并检查')).ready);
  await write(button('发布市场'));
  await staff.setViewportSize({ width: 390, height: 844 });
  await button('English').press('Enter');
  await region
    .getByRole('combobox', { name: 'Market', exact: true })
    .selectOption('DE');
  await region.getByRole('checkbox', { name: 'USD' }).press('Space');
  await region.getByRole('checkbox', { name: 'zh-CN' }).check();
  await region.getByText(/Preview · EUR · EUR \/ USD/).waitFor();
  await write(button('Save market draft'));
  assert.equal((await current('DE')).active, false);
  assert(!(await preview(staff, button)).ready);
  const price = {
    marketId: de.id,
    productId,
    unit: 'product:' + productId,
    currency: 'EUR',
    revision: 0,
    price: '27',
    comparePrice: null,
    enabled: true,
  };
  const set = await staff.request.put('/api/admin/market-prices', {
    data: price,
  });
  assert.equal(set.status(), 200, await set.text());
  assert((await preview(staff, button)).ready);
  await write(button('Publish market'));
  const published = await current('DE');
  assert.equal(published.live.preferred, 'EUR');
  assert.deepEqual(published.live.currencies, ['EUR', 'USD']);
  const estimate = async (country, currency, status) => {
    const response = await buyer.request.post('/api/orders/estimate', {
      data: { country, currency, items: [{ productId, quantity: 1 }] },
    });
    assert.equal(response.status(), status);
    if (status === 200)
      assert.equal((await response.json()).estimate.currency, currency);
  };
  await estimate('DE', 'USD', 200);
  await estimate('DE', 'EUR', 200);
  await prisma.marketPrice.deleteMany({ where: { marketId: de.id } });
  await estimate('DE', 'EUR', 400); // no same-currency price; never relabel the USD product
  const checkout = async n => {
    await buyer.goto('/checkout');
    await buyer
      .locator('#country option[value=US]')
      .waitFor({ state: 'attached' });
    assert.equal(await buyer.locator('#country option[value=DE]').count(), n);
  };
  await checkout(1);
  await region.getByRole('checkbox', { name: 'Berlin route' }).press('Space');
  await region.getByText(/Unavailable · Current default/).waitFor();
  await checkout(0);
  await estimate('DE', 'USD', 400);
  await region
    .getByRole('combobox', { name: 'Market', exact: true })
    .selectOption('US');
  await region.getByLabel(/Blocked category IDs/).fill(before.categoryId);
  await write(button('Save market draft'));
  await estimate('US', 'USD', 200);
  assert(!(await preview(staff, button)).ready);
  await policy(staff.request, 'en-US', 'shipping', [
    'Test area',
    'Test fees',
    'Test delivery',
  ]);
  assert((await preview(staff, button)).ready);
  await write(button('Publish market'));
  await estimate('US', 'USD', 400);
  await write(button('Disable market'));
  assert.equal((await current('US')).salesEnabled, false);
  await buyer.goto('/account/orders/' + orderId);
  await buyer.getByText(/\$114/).first().waitFor();
  await reporting();
  console.log(
    'US USD + DE EUR/USD, draft/version and permission gates, live routes, category, original USD 114 and GBP audit OK',
  );
  await require('./regional.cjs')(prisma, staff, buyer, productId, {
    region,
    write,
    button,
    current,
    estimate,
  });
  await reporting();
};
