const assert = require('node:assert/strict');
const fs = require('node:fs');
module.exports = async (
  db,
  staff,
  buyer,
  productId,
  { region, write, button, current, estimate },
) => {
  const ja = 'ja-JP',
    fr = 'fr-FR',
    en = 'en-US';
  const content = Object.fromEntries(
    fs
      .readdirSync('public/locales/en-US')
      .filter(f => f.endsWith('.json') && f !== 'admin.json')
      .map(f => [
        f.slice(0, -5),
        JSON.parse(fs.readFileSync('public/locales/en-US/' + f, 'utf8')),
      ]),
  );
  const languageDirectory = [en, 'zh-CN', ja, fr].map(code => ({
    code,
    state: 'published',
    ...(code === ja || code === fr ? { source: en, fallback: en } : {}),
  }));
  for (const locale of [ja, fr]) {
    const pack = await db.languagePack.create({ data: { locale, content } });
    await db.languagePackHead.create({ data: { locale, packId: pack.id } });
  }
  await db.systemSettings.update({
    where: { id: 'global' },
    data: { defaultLanguage: en, languageDirectory },
  });
  const regionalRules = {
    language: fr,
    format: fr,
    postalDigits: 5,
    split: 0,
    callingCode: '33',
    domesticMin: 10,
    domesticMax: 10,
    trunk: true,
  };
  for (const [countryCode, currency, price] of [
    ['JP', 'JPY', 1599],
    ['FR', 'EUR', 12.34],
  ]) {
    if (countryCode === 'FR') {
      const de = await current('DE');
      await region.getByText('创建停用市场', { exact: true }).click();
      await region.getByLabel('两位国家代码', { exact: true }).fill('FR');
      await region.getByLabel('市场名称', { exact: true }).fill('Region FR');
      await region
        .getByRole('combobox', { name: '运费原币', exact: true })
        .selectOption('EUR');
      await region.getByLabel(/复制语言/).selectOption(de.id);
      await write(button('创建市场'));
      const fr = await current('FR');
      assert(!fr.salesEnabled && !fr.active);
      assert.deepEqual(fr.draft.languages, de.live.languages);
      assert.deepEqual(fr.zones, []);
      const copy = await db.marketConfig.findUniqueOrThrow({
        where: { id: fr.id },
      });
      assert.equal(copy.policyApproval, null);
      assert.equal(copy.taxRate, null);
      assert.deepEqual(copy.logisticsPartners, []);
      console.log(
        'F2: France copy inactive, languages only with currencies, no fees/lanes/approvals',
      );
    } else {
      const res = await staff.request.put('/api/admin/sales-markets', {
        data: {
          action: 'create',
          countryCode,
          countryName: 'Region JP',
          currency,
        },
      });
      assert.equal(res.status(), 200);
    }
    const market = await db.marketConfig.update({
      where: { countryCode },
      data: {
        salesEnabled: countryCode === 'FR',
        currency,
        countryName: 'Region ' + countryCode,
        languages: [en, countryCode === 'JP' ? ja : fr],
        ...(countryCode === 'FR' ? { regionalRules } : {}),
        taxRate: 0,
        dutyRate: 0,
        insuranceRate: 0,
        quoteTtlSeconds: 300,
        shippingZones: {
          create: { code: countryCode, name: countryCode, baseFee: 0 },
        },
      },
    });
    await estimate(countryCode, currency, 400);
    await db.marketPrice.create({
      data: {
        marketId: market.id,
        unit: 'product:' + productId,
        currency,
        price,
        enabled: true,
        revision: 1,
        operator: 'fixture',
      },
    });
    if (countryCode === 'JP') continue;
    const res = await buyer.request.post('/api/orders/estimate', {
      data: {
        country: countryCode,
        currency,
        items: [{ productId, quantity: 1 }],
      },
    });
    assert.equal(res.status(), 200, await res.text());
    assert.equal((await res.json()).estimate.total, price);
  }
  await button('重新加载市场').press('Enter');
  await region
    .locator('option[value=JP]')
    .first()
    .waitFor({ state: 'attached' });
  await region
    .getByRole('combobox', { name: '选择市场', exact: true })
    .selectOption('JP');
  await region.getByLabel('配置地区规则').press('Space');
  await region.getByLabel('市场默认语言').selectOption(ja);
  for (const [label, v] of [
    ['金额与日期格式', ja],
    ['邮编位数', '7'],
    ['可选连字符位置', '3'],
    ['国际区号', '81'],
    ['国内号码最短位数', '10'],
    ['国内号码最长位数', '11'],
  ])
    await region.getByLabel(label).fill(v);
  await region.getByLabel('国际号码省略一位国内前缀').press('Space');
  for (const width of [320, 1024, 1920]) {
    await staff.setViewportSize({ width, height: 850 });
    assert(
      await region.evaluate(el => el.scrollWidth <= el.clientWidth + 1),
      'overflow ' + width,
    );
  }
  await write(button('保存市场草稿'));
  await require('./market-activation.cjs').prepare(
    db,
    staff,
    buyer,
    productId,
    { region, button, current, write },
  );
  assert.equal((await current('JP')).live.region.language, ja);
  await estimate('JP', 'HKD', 400);
  const addr = '/api/user/addresses',
    api = buyer.request;
  const data = {
    country: 'JP',
    firstName: 'Test',
    lastName: 'Shop',
    city: 'Tokyo',
    state: 'Tokyo',
    addressLine1: 'Example 1',
    phone: '+81 90 1234 5678',
    postalCode: '100-0001',
  };
  const post = async patch => api.post(addr, { data: { ...data, ...patch } });
  for (const field of ['postalCode', 'phone']) {
    const r = await post({ [field]: '123' });
    assert.equal(r.status(), 400);
    assert.equal((await r.json()).field, field);
  }
  const created = await post({});
  assert.equal(created.status(), 200, await created.text());
  const { id } = (await created.json()).data;
  assert.equal(
    (await api.patch(addr + '/' + id, { data: { country: 'FR' } })).status(),
    400,
  );
  const prefs = '/api/shopping-preferences',
    read = async () => (await api.get(prefs)).json();
  const choose = async (locale, status = 200) => {
    const { owner, previous, markets } = await read();
    const jp = markets.find(m => m.country === 'JP');
    assert.deepEqual(jp.languages, [en, ja]);
    const body = {
      owner,
      previous,
      country: 'JP',
      currency: 'JPY',
      revision: jp.revision,
      locale,
    };
    if (!previous.startsWith('JP.') && status === 200)
      body.version = (
        await (
          await api.put(prefs, { data: { ...body, preview: true } })
        ).json()
      ).version;
    const r = await api.put(prefs, { data: body });
    assert.equal(r.status(), status, await r.text());
  };
  await choose(fr, 400);
  await choose(en);
  await choose(ja);
  await buyer.goto('/account/addresses');
  await buyer
    .getByText(/Example 1/)
    .first()
    .waitFor();
  assert.equal(await buyer.locator('html').getAttribute('lang'), ja);
  await db.systemSettings.update({
    where: { id: 'global' },
    data: {
      languageDirectory: languageDirectory.map(l =>
        l.code === ja ? { ...l, state: 'disabled' } : l,
      ),
    },
  });
  await buyer.reload();
  assert.equal(await buyer.locator('html').getAttribute('lang'), en);
  assert.equal((await read()).previous, 'JP.JPY');
  assert.equal(
    (await db.address.findUniqueOrThrow({ where: { id } })).country,
    'JP',
  );
  await write(button('停用市场'));
  assert(!(await current('JP')).active);
  await db.marketConfig.update({
    where: { countryCode: 'JP' },
    data: { requiresNationalId: true, salesEnabled: true },
  });
  await estimate('JP', 'JPY', 400);
  await db.shippingZone.updateMany({
    where: { code: 'FR' },
    data: { feeCurrency: 'USD' },
  });
  await estimate('FR', 'EUR', 400);
  console.log(
    'Regional admin 320/1024/1920, JP 1599 / FR 12.34, HKD denied, postal/phone, preference fallback retained JPY, national ID and lane currency denied',
  );
};
