const assert = require('node:assert/strict');

module.exports = async function checkFilters(page) {
  const language = page.getByRole('combobox', {
    name: /目标语言|Target language/,
  });
  const status = page.getByRole('combobox', { name: /状态|Status/ });
  const search = page.getByRole('searchbox', {
    name: /资源筛选|Filter resources/,
  });
  const rescan = page.getByRole('button', { name: /重新扫描|Rescan/ });
  const controls = [language, search, status, rescan];
  const boxes = () =>
    Promise.all(controls.map(control => control.boundingBox()));
  await require('./admin-layout.cjs')(page);
  await status.scrollIntoViewIfNeeded();
  const initial = await boxes();
  const original = await status.inputValue();
  if (
    await status.evaluate(
      el => getComputedStyle(el).appearance === 'base-select',
    )
  ) {
    await status.press('Space');
    const options = status.locator('option');
    await require('./dropdown-highlight.cjs')(
      options,
      status.locator('option:not(:checked)').first(),
    );
    await page.keyboard.press('Escape');
    assert.equal(await status.inputValue(), original);
  }
  for (const value of ['', 'pending']) {
    await status.selectOption(value);
    for (const select of [language, status]) {
      assert(
        await select.evaluate(el => el.scrollHeight <= el.clientHeight),
        'Selected value and arrow should fit on one line',
      );
    }
    assert.deepEqual(await boxes(), initial, 'Changing status shifted filters');
  }
  await status.selectOption(original);
  assert(initial[1].width >= 140, 'Search field collapsed');
  assert(initial[1].width <= 448.1, 'Search field exceeds 28rem');
  for (const box of initial) {
    assert.equal(box.height, 40);
    assert(box.x >= 0 && box.x + box.width <= page.viewportSize().width);
  }
};
