const assert = require('node:assert/strict');

async function highlight(items, expected) {
  const rows = await items.evaluateAll(options =>
    options
      .map(row => ({
        text: row.textContent,
        color: getComputedStyle(row).backgroundColor,
      }))
      .filter(row => row.color !== 'rgba(0, 0, 0, 0)'),
  );
  assert.deepEqual(
    rows.map(row => row.text),
    [await expected.textContent()],
  );
  return rows[0].color;
}

module.exports = async function checkHighlight(items, target, selected) {
  await selected.waitFor();
  const initial = await highlight(items, selected);
  await target.hover();
  assert.equal(await highlight(items, target), initial);
  await items.page().mouse.move(1, 1);
  assert.equal(await highlight(items, selected), initial);
};
