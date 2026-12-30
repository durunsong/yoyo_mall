const assert = require('node:assert/strict');
module.exports = async function cartLanguage(
  prisma,
  page,
  product,
  variant,
  guest,
) {
  const main = page.locator('main');
  if (guest) {
    const { attributes } = await prisma.productVariant.findUniqueOrThrow({
      where: { id: variant.id },
      include: { attributes: true },
    });
    await prisma.catalogTranslation.createMany({
      data: [
        ['product:' + product.id, 'name', '双语桌', 'Writing desk'],
        ['variant:' + variant.id, 'name', '海蓝', 'Ocean blue'],
        ['attribute:' + attributes[0].id, 'name', '颜色', 'Shade'],
        ['attribute:' + attributes[0].id, 'value', '蔚蓝', 'Azure'],
      ].flatMap(([resource, field, zh, en]) =>
        ['zh-CN', 'en-US'].map((locale, i) => ({
          resource,
          field,
          locale,
          text: i ? en : zh,
          sourceVersion: 'fixture',
          published: true,
        })),
      ),
    });
  }
  const cart = async () =>
    (await (await page.request.get('/api/cart')).json()).data.items;
  const before = !guest && (await cart());
  for (const [button, option, label] of [
    ['Change language', /中文/, '双语桌 · 海蓝'],
    ['切换语言', /English/, 'Writing desk · Ocean blue'],
  ]) {
    await page
      .getByRole('button', { name: button, exact: true })
      .first()
      .press('Enter');
    await page.getByRole('menuitem', { name: option }).press('Enter');
    await main.getByText(label, { exact: false }).first().waitFor();
    if (!guest) {
      const rows = await cart();
      const identity = items =>
        items.map(({ id, variantId, quantity, price, currency }) => [
          id,
          variantId,
          quantity,
          price,
          currency,
        ]);
      assert.deepEqual(identity(rows), identity(before));
      const line = rows.find(r => r.variantId === variant.id);
      assert.equal(line.variant.sku, variant.sku);
      assert.equal(
        line.variant.attributes[0].value,
        button === 'Change language' ? '蔚蓝' : 'Azure',
      );
    }
  }
  console.log(
    guest
      ? 'Guest variant follows language in place'
      : 'Account line IDs, SKU, price and quantities stable across languages',
  );
};
