const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const adminSession = require('./admin-session.cjs');
const fs = require('node:fs');
module.exports = async (db, base) => {
  const en = 'en-US',
    ja = 'ja-JP',
    fr = 'fr-FR',
    zh = 'zh-CN';
  const content = Object.fromEntries(
    fs
      .readdirSync('public/locales/en-US')
      .filter(f => f.endsWith('.json') && f !== 'admin.json')
      .map(f => [
        f.slice(0, -5),
        JSON.parse(fs.readFileSync('public/locales/en-US/' + f, 'utf8')),
      ]),
  );
  for (const locale of [ja, fr]) {
    const pack = await db.languagePack.create({ data: { locale, content } });
    await db.languagePackHead.upsert({
      where: { locale },
      create: { locale, packId: pack.id },
      update: { packId: pack.id },
    });
  }
  await db.systemSettings.update({
    where: { id: 'global' },
    data: {
      defaultLanguage: zh,
      languageDirectory: [
        { code: zh, state: 'published' },
        ...[en, ja, fr].map((code, i) => ({
          code,
          displayName: ['English', '日本語', 'Français'][i],
          state: 'published',
          source: zh,
          autoTranslate: true,
        })),
      ],
    },
  });
  // B3 exercises a later glossary revision in the shared catalog database.
  await db.translationTerm.updateMany({
    where: { locale: en, term: '黑色' },
    data: { target: 'Black', revision: { increment: 1 } },
  });
  const category = await db.category.create({
    data: { slug: 'shirts-' + randomUUID(), name: '夏季短袖' },
  });
  await adminSession(db, base, async ({ a, ctx, localOnly }) => {
    const press = (root, name) =>
      root.getByRole('button', { name, exact: true }).first().press('Enter');
    const api = ctx.request,
      sku = 'shirt-' + randomUUID();
    const form = a.getByRole('dialog');
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto('/admin/products');
    await press(a, '添加商品');
    for (const [field, text] of Object.entries({
      name: '棉质短袖',
      sku,
      price: '22',
      inventoryQuantity: '21',
    }))
      await form.locator('#add-' + field).fill(text);
    await form.locator('#add-category').click();
    await a.getByRole('option', { name: category.name }).click();
    for (const [i, color] of ['黑色', '白色'].entries()) {
      await press(form, '添加规格');
      const line = form.getByRole('group', {
        name: '规格 ' + (i + 1),
        exact: true,
      });
      const size = i ? 'S' : 'M';
      for (const [label, text] of Object.entries({
        规格名称: color + ' ' + size,
        '规格 SKU': sku + '-' + size,
        规格价格: '22',
        库存总量: '9',
      }))
        await line.getByLabel(label).fill(text);
      for (const [n, [label, text]] of [
        ['颜色', color],
        ['尺码', size],
      ].entries()) {
        await press(line, '添加属性');
        await line.getByLabel('属性名').nth(n).fill(label);
        await line.getByLabel('属性值').nth(n).fill(text);
      }
    }
    const [saved] = await Promise.all([
      a.waitForResponse(
        r =>
          r.url() === base + '/api/products' && r.request().method() === 'POST',
      ),
      press(form, '保存草稿并一键翻译'),
    ]);
    assert.equal(saved.status(), 201, await saved.text());
    const {
      data: { id, slug },
    } = await saved.json();
    await form.locator('#edit-name').waitFor();
    assert.equal(
      (
        await api.post('/api/products', {
          data: saved.request().postDataJSON(),
        })
      ).status(),
      400,
    );
    assert.equal(await db.product.count({ where: { sku } }), 1);
    const item = '/api/products/' + id,
      root = '/api/admin/translations',
      url = root + '/product-release?id=' + id;
    const guest = await ctx
      .browser()
      .newContext({ baseURL: base, locale: 'en-US' });
    await guest.route('**/*', localOnly);
    guest.setDefaultTimeout(12000);
    const see = async locale => {
      await guest.addCookies([{ url: base, name: 'locale', value: locale }]);
      return (await (await guest.request.get(item)).json()).data;
    };
    assert.equal((await guest.request.get(item)).status(), 404);
    assert.equal((await guest.request.get(url)).status(), 401);
    assert.equal(
      (await api.patch(item, { data: { status: 'PUBLISHED' } })).status(),
      409,
    );
    const names = ['Cotton tee', '綿のシャツ', 'Tissu souple'];
    const prepare = async (locale, index) => {
      for (const [kind, key] of [
        ['product', id],
        ['category', category.id],
      ]) {
        const endpoint =
          root + `?scope=preparation&locale=${locale}&kind=${kind}&id=${key}`;
        const { rows } = await (await api.get(endpoint)).json();
        for (const row of rows) {
          const { key, revision, field, original } = row;
          const text =
            {
              棉质短袖: names[index],
              夏季短袖: ['Shirts', '夏の服', 'Chemises'][index],
              黑色: ['Black', '黒', 'Noir'][index],
              白色: ['White', '白', 'Blanc'][index],
            }[original] ??
            original
              .replace('黑色', ['Black', '黒', 'Noir'][index])
              .replace('白色', ['White', '白', 'Blanc'][index]);
          if (!['value', 'name'].includes(field) || text === original) continue;
          const res = await api.post(endpoint, {
            data: { key, revision, text, action: 'draft' },
          });
          assert.equal(res.status(), 200, await res.text());
        }
      }
    };
    await prepare(en, 0);
    await prepare(ja, 1);
    assert(
      await db.translationIntent.count({
        where: { productId: id, locale: fr, completedAt: null },
      }),
    );
    await press(form, '编辑译文');
    await form.getByLabel('译文语言').selectOption(ja);
    await form
      .getByLabel('候选 · ja-JP · 商品名称', { exact: true })
      .fill('手直しシャツ');
    await press(form, '保存并锁定 · 商品名称');
    await form.getByText(/候选已保存并保护/).waitFor();
    const preview = async () => {
      const [res] = await Promise.all([
        a.waitForResponse(
          r => r.url() === base + url && r.request().method() === 'GET',
        ),
        press(form, '预览已保存版本'),
      ]);
      assert.equal(res.status(), 200, await res.text());
      return res.json();
    };
    const snap = await preview();
    assert.deepEqual(
      snap.groups.map(g => g.ready),
      [true, true, false],
      JSON.stringify(snap),
    );
    const select = (s, ...codes) => ({
      revision: s.revision,
      groups: s.groups
        .filter(g => codes.includes(g.locale))
        .map(({ locale, revision }) => ({ locale, revision })),
    });
    const submit = async (data, status) => {
      const res = await api.post(url, { data });
      assert.equal(res.status(), status, await res.text());
      return res.json();
    };
    assert.equal((await submit(select(snap, en, fr), 409)).error, 'REQUIRED');
    const command = select(snap, en, ja);
    await db.$executeRawUnsafe(
      `ALTER TABLE translation_refreshes ADD CONSTRAINT interrupt_product CHECK (NOT ('product:${id}'=ANY(resources)))`,
    );
    try {
      await submit(command, 503);
    } finally {
      await db.$executeRawUnsafe(
        'ALTER TABLE translation_refreshes DROP CONSTRAINT interrupt_product',
      );
    }
    assert.equal(
      await db.catalogTranslation.count({
        where: { resource: 'product:' + id },
      }),
      0,
    );
    assert.equal((await guest.request.get(item)).status(), 404);
    const publish = async (...codes) => {
      for (const locale of codes)
        await form
          .getByRole('checkbox', { name: locale + ' · 就绪' })
          .press('Space');
      const [response] = await Promise.all([
        a.waitForResponse(
          r => r.url() === base + url && r.request().method() === 'POST',
        ),
        press(form, '确认保存并发布 · zh-CN + ' + codes.length),
      ]);
      assert.equal(response.status(), 200, await response.text());
      await form.waitFor({ state: 'hidden' });
      return response.json();
    };
    const live = await publish(en, ja);
    assert.equal((await submit(command, 200)).receipt, live.receipt);
    assert.equal((await see(fr)).name, '棉质短袖');
    const identity = p => [
      p.id,
      p.price,
      p.currency,
      p.variants.map(v => [v.id, v.sku, v.inventory.quantity, v.price]),
    ];
    const english = await see(en);
    assert.equal(english.name, names[0]);
    const black = english.variants.find(v => v.sku === sku + '-M');
    const jp = await see(ja);
    assert.equal(jp.name, '手直しシャツ');
    assert.equal(jp.category.name, '夏の服');
    assert.deepEqual(identity(jp), identity(english));
    const p = await guest.newPage();
    const go = async path => {
      await Promise.all([
        p.waitForResponse(r => r.url().endsWith('/api/auth/session')),
        p.goto(path, { waitUntil: 'domcontentloaded' }),
      ]);
    };
    await go('/ja-JP/categories/' + category.slug);
    await p
      .locator('main')
      .getByText(jp.name, { exact: true })
      .first()
      .waitFor();
    await go('/ja-JP/products?search=' + sku);
    await p
      .locator('main')
      .getByText(jp.name, { exact: true })
      .first()
      .waitFor();
    await go('/en-US/products/' + id);
    await press(p, /Black M/);
    const change = async label => {
      await press(p, /^(Change language|切换语言)$/);
      await p.getByRole('menuitem', { name: label }).press('Enter');
    };
    await change('日本語');
    await p
      .getByRole('button', { name: /黒 M/, pressed: true })
      .first()
      .waitFor();
    assert(p.url().includes(black.id));
    await go(p.url());
    await p
      .getByRole('heading', { name: jp.name, exact: true })
      .first()
      .waitFor();
    await press(p, 'Add to Cart');
    await p
      .getByRole('dialog')
      .getByText(jp.name + ' · 黒 M')
      .first()
      .waitFor();
    await p.keyboard.press('Escape');
    await go('/cart');
    const cart = label => p.locator('main').getByText(label).first().waitFor();
    await cart(jp.name + ' · 黒 M');
    const checkCart = async () => {
      const lines = await p.evaluate(
        () => JSON.parse(localStorage.getItem('yoyo:guest')).items,
      );
      assert.deepEqual(lines, [
        { productId: id, variantId: black.id, quantity: 1 },
      ]);
    };
    await checkCart();
    await change('English');
    await cart(english.name + ' · Black M');
    await checkCart();
    await change('日本語');
    await cart(jp.name + ' · 黒 M');
    await checkCart();
    await prepare(fr, 2);
    const reopen = async () => {
      await a.goto('/admin/products?id=' + id);
      await press(a, '编辑商品 棉质短袖');
      await form.locator('#edit-name').waitFor();
    };
    await reopen();
    await preview();
    await publish(fr);
    assert.equal((await see(fr)).name, names[2]);
    assert.deepEqual(identity(await see(ja)), identity(english));
    assert.equal((await see(ja)).name, jp.name);
    const fresh = await (await api.get(url)).json();
    const color = await db.variantAttribute.findFirstOrThrow({
      where: { variantId: black.id, name: '颜色' },
    });
    await db.variantAttribute.update({
      where: { id: color.id },
      data: { value: '深黑色' },
    });
    assert.equal((await submit(select(fresh, ja), 409)).error, 'STALE');
    const changed = await (await api.get(url)).json();
    assert(!changed.groups.find(g => g.locale === ja).ready);
    assert.equal((await submit(select(changed, ja), 409)).error, 'REQUIRED');
    await db.variantAttribute.update({
      where: { id: color.id },
      data: { value: color.value },
    });
    await reopen();
    await press(form, '编辑在售文案草稿');
    await form.getByLabel('草稿名称').fill('新款短袖');
    await press(form, '保存草稿');
    await form.getByText(/原文草稿已保存/).waitFor();
    assert.equal((await see(zh)).name, '棉质短袖');
    assert.equal(
      (await api.put(item, { data: { name: '绕过' } })).status(),
      409,
    );
    await press(form, '取消');
    await a.getByRole('checkbox', { name: '选择商品 棉质短袖' }).click();
    await press(a, '批量操作');
    const [bulk] = await Promise.all([
      a.waitForResponse(
        r => r.url() === base + item && r.request().method() === 'PATCH',
      ),
      a.getByRole('menuitem', { name: '批量发布' }).press('Enter'),
    ]);
    assert.equal(bulk.status(), 409);
    await reopen();
    // A previous manual translation in the source slot must not silently hide the new original.
    const ref = { resource: 'product:' + id, locale: zh, field: 'name' };
    await db.catalogTranslation.create({
      data: {
        ...ref,
        text: '旧人工名称',
        published: true,
        sourceVersion: 'legacy',
      },
    });
    assert.equal((await (await api.get(url)).json()).error, 'SOURCE_CONFLICT');
    await db.catalogTranslation.delete({
      where: { resource_field_locale: ref },
    });
    await db.systemSettings.update({
      where: { id: 'global' },
      data: { defaultLanguage: en },
    });
    const revised = await preview();
    assert(revised.groups.every(g => !g.ready));
    await publish();
    assert.equal((await see(zh)).name, '新款短袖');
    await db.product.update({ where: { id }, data: { saleCountries: ['ZZ'] } });
    assert.equal((await guest.request.get(item)).status(), 404);
    assert.equal((await submit(select(revised, ja), 409)).error, 'MARKET');
    await db.product.update({
      where: { id },
      data: { status: 'ARCHIVED', saleCountries: [] },
    });
    assert.equal((await guest.request.get(item)).status(), 404);
    assert.equal((await api.get(url)).status(), 409);
    await guest.close();
    console.log(
      'D3: atomic release, retries, localized category/list/detail/cart, SKU, live drafts and legacy guards OK',
    );
  });
};
