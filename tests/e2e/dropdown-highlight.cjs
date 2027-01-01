const assert = require('node:assert/strict');

module.exports = async function checkHighlight(items, target) {
  await target.hover();
  const highlighted = await items.evaluateAll(rows =>
    rows
      .filter(
        row => getComputedStyle(row).backgroundColor !== 'rgba(0, 0, 0, 0)',
      )
      .map(row => row.textContent),
  );
  assert.deepEqual(highlighted, [await target.textContent()]);
};
