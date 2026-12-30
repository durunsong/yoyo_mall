const assert = require('node:assert/strict');
module.exports = async (db, admin, page) => {
  const api = '/api/admin/service-releases';
  const read = async () =>
    (await page.request.get('/api/footer-config')).json();
  await page.setViewportSize({ width: 1280, height: 860 });
  const initial = await read();
  assert.equal((await page.request.put(api, { data: {} })).status(), 401);
  const section = await db.footerSection.create({
    data: {
      key: 'legacy',
      title: 'Legacy',
      titleEn: 'Shop',
      titleZh: '商城',
      links: {
        create: [
          {
            href: '/help',
            name: 'Original help',
            nameEn: 'Old help',
            nameZh: '选购指南',
          },
          {
            href: '/support',
            name: 'Support',
            nameEn: 'Service desk',
            nameZh: '服务中心',
          },
          {
            href: '/products',
            name: 'Catalog',
            nameZh: '商店商品',
            nameEn: 'Store items',
          },
          { href: '/not-a-page', name: 'Broken target' },
        ],
      },
    },
  });
  const btn = (root, name) => root.getByRole('button', { name, exact: true });
  const press = (root, name) => btn(root, name).press('Enter');
  const act = async (name, path = api) => {
    const wait = admin.waitForResponse(
      r => r.url().endsWith(path) && r.request().method() === 'PUT',
    );
    await press(admin, name);
    assert.equal((await wait).status(), 200, name);
  };
  await admin.goto('/admin/footer-config');
  await press(admin, '展开或收起Legacy');
  await press(admin, '编辑链接Original help');
  await admin.getByLabel('英文名称', { exact: true }).fill('Buying guide');
  const link = await db.footerLink.findFirstOrThrow({
    where: { href: '/help' },
  });
  await act('保存', '/api/admin/footer-links/' + link.id);
  await admin.getByRole('dialog').waitFor({ state: 'hidden' });
  const live = await read();
  const old = live.sections.find(s => s.id === section.id);
  assert.deepEqual(
    [old.title, old.titleZh, old.titleEn],
    ['Legacy', '商城', 'Shop'],
  );
  assert.equal(
    old.links.some(l => l.name === 'Broken target'),
    false,
  );
  assert.equal(old.links.find(l => l.id === link.id).nameZh, '选购指南');
  assert.equal(
    (
      await admin.request.put('/api/admin/footer-links/' + link.id, {
        data: { href: '//untrusted.invalid' },
      })
    ).status(),
    400,
  );
  await admin.getByLabel('内容语言').selectOption('en-US');
  await admin.getByLabel('退换条件').fill('Approved sample terms');
  await admin.getByLabel('退换步骤').fill('Contact the test desk');
  await admin.getByLabel('编辑器界面语言').selectOption('en-US');
  assert.equal(
    await admin.getByLabel('Content language').inputValue(),
    'en-US',
  );
  assert.equal(
    await admin.getByLabel('Conditions').inputValue(),
    'Approved sample terms',
  );
  await act('Save draft');
  const main = page.getByRole('main');
  const footer = page.getByRole('contentinfo');
  const check = async expected => {
    await page.goto('/en-US');
    await footer.getByRole('link', { name: 'Buying guide' }).waitFor();
    await page
      .locator('header')
      .getByRole('link', { name: 'Store items' })
      .first()
      .waitFor();
    for (const via of ['footer', 'help', 'direct']) {
      if (via === 'help') {
        await footer.getByRole('link', { name: 'Buying guide' }).press('Enter');
        await main.getByRole('heading', { name: 'Buying guide' }).waitFor();
        await main.locator('a[href="/returns"]').press('Enter');
      } else if (via === 'footer')
        await footer.locator('a[href="/returns"]').press('Enter');
      else await page.goto('/returns');
      await page.waitForURL('**/returns');
      for (const text of expected)
        await main.getByText(text, { exact: true }).waitFor();
    }
  };
  const prior = initial.policies['en-US'].returns;
  assert.doesNotMatch(JSON.stringify(await read()), /Approved sample/);
  await check(prior);
  const approve = {
    action: 'approve',
    revision: 1,
    source: 'fixture-approval',
    slug: 'returns',
    locale: 'en-US',
  };
  for (const data of [
    { ...approve, source: ' ' },
    { ...approve, paragraphs: ['not saved'] },
    { ...approve, scope: 'other' },
  ])
    assert.equal((await admin.request.put(api, { data })).status(), 400);
  await admin
    .getByLabel('Approval reference', { exact: true })
    .fill('fixture-approval');
  await act('Approve and publish');
  assert.equal((await admin.request.put(api, { data: approve })).status(), 409);
  assert.doesNotMatch(JSON.stringify(await read()), /fixture-approval/);
  const approved = ['Approved sample terms', 'Contact the test desk'];
  await check(approved);
  await admin.getByLabel('Conditions').fill('Second pending version');
  await act('Save draft');
  assert.deepEqual((await read()).policies['en-US'].returns, approved);
  await press(page, 'Change language');
  await page.getByRole('menuitem', { name: /中文/ }).press('Enter');
  await main
    .getByText(initial.policies['zh-CN'].returns[0], { exact: true })
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await footer.getByRole('link', { name: '选购指南' }).waitFor();
  await press(page, '菜单');
  await page
    .getByRole('dialog')
    .getByRole('link', { name: '服务中心' })
    .press('Enter');
  await main.getByRole('heading', { name: '服务中心' }).waitFor();
  await main.getByRole('link', { name: '选购指南' }).press('Enter');
  await main.getByRole('heading', { name: '选购指南' }).waitFor();
  await db.serviceRelease.create({
    data: {
      scope: 'other',
      locale: 'en-US',
      slug: 'returns',
      revision: 2,
      publishedVersion: 1,
      approved: ['Not our market', 'Other policy'],
      source: 'other-market',
    },
  });
  await page.goto('/en-US');
  await footer.getByRole('link', { name: 'Buying guide' }).waitFor();
  await act('Withdraw');
  await footer.locator('a[href="/returns"]').press('Enter');
  await main
    .getByText('This information is not available in English.')
    .waitFor();
  assert.doesNotMatch(
    JSON.stringify(await read()),
    /Not our market|Second pending version|Approved sample/,
  );
  await admin.getByRole('tab', { name: '联系信息' }).click();
  const contact = await db.footerContact.findFirstOrThrow();
  await admin.getByLabel('联系核验来源').fill('fixture-2');
  await act('核验联系信息');
  assert.equal((await read()).contacts[0].value, contact.value);
  assert.equal(
    (
      await admin.request.put('/api/admin/footer-contacts/' + contact.id, {
        data: { value: 'changed@example.invalid' },
      })
    ).status(),
    200,
  );
  assert.equal((await read()).contacts.length, 0);
  assert.equal(
    (
      await admin.request.put(api, {
        data: {
          action: 'verify',
          id: contact.id,
          updatedAt: contact.updatedAt.toISOString(),
          source: 'stale',
        },
      })
    ).status(),
    409,
  );
  const address = await db.footerContact.create({
    data: { type: 'address', label: 'Desk', value: '测试区 A-07 / Desk 02' },
  });
  assert.equal((await read()).contacts.length, 0);
  assert.equal(
    (
      await admin.request.put(api, {
        data: {
          action: 'verify',
          id: address.id,
          updatedAt: address.updatedAt.toISOString(),
          source: 'address-review',
        },
      })
    ).status(),
    200,
  );
  for (const locale of ['en-US', 'zh-CN']) {
    await page.goto('/' + locale);
    await page.goto('/contact');
    await main.getByText(address.value, { exact: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), locale);
  }
  console.log(
    'Bilingual legacy links, approval from saved version, three entry points, mobile switch, withdrawal, market and contact isolation OK',
  );
};
