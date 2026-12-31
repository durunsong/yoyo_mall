const assert = require('node:assert/strict');
module.exports = async (a, base, sku, category, beforeSave) => {
  const press = (root, name) =>
    root.getByRole('button', { name, exact: true }).first().press('Enter');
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
  await beforeSave?.();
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
  return { id, slug, saved };
};
