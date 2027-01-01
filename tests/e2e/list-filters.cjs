const assert = require('node:assert/strict');

module.exports = async function checkListFilters(
  page,
  placeholder,
  orders = false,
) {
  const search = page.getByPlaceholder(placeholder).filter({ visible: true });
  await search.waitFor();
  const box = await search.boundingBox();
  const width = page.viewportSize().width;
  assert(box.width >= 200 && box.width <= 448.1, `Search width: ${box.width}`);
  assert(box.x >= 0 && box.x + box.width <= width, 'Search outside viewport');
  if (orders) {
    const status = page.getByRole('combobox', { name: '订单状态' });
    const download = page.getByRole('button', { name: '导出数据' });
    await status.click();
    const options = page.getByRole('listbox').getByRole('option');
    const checkHighlight = require('./dropdown-highlight.cjs');
    await checkHighlight(options, options.nth(1), options.first());
    assert.equal(await options.first().getAttribute('data-state'), 'checked');
    await page.keyboard.press('Escape');
    await download.press('Enter');
    const actions = page.getByRole('menuitem');
    await checkHighlight(actions, actions.nth(1));
    await page.keyboard.press('Escape');
    for (const item of [status, download]) {
      await item.waitFor();
      const rect = await item.boundingBox();
      assert(rect.x >= 0 && rect.x + rect.width <= width);
      assert(Math.abs(rect.height - box.height) < 1);
      if (width >= 1200) assert(Math.abs(rect.y - box.y) <= 1);
    }
  }
};
