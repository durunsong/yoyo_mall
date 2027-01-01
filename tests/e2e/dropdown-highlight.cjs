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
    expected ? [await expected.textContent()] : [],
  );
  return rows[0]?.color;
}

module.exports = async function checkHighlight(items, target, selected) {
  const first = selected ?? items.first();
  await first.waitFor();
  const initial = await highlight(items, first);
  // The production build may rewrite Demo C's OKLCH to Lab. Compare pixels, not CSS syntax.
  const [actual, demo] = await items.page().evaluate(color => {
    const ctx = new OffscreenCanvas(1, 1).getContext('2d');
    return [color, 'oklch(0.696 0.17 162.48 / 10%)'].map(value => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    });
  }, initial);
  assert.deepEqual(actual, demo, `Unexpected dropdown highlight: ${initial}`);
  await target.hover();
  assert.equal(await highlight(items, target), initial);
  await items.page().mouse.move(1, 1);
  assert.equal(
    await highlight(items, selected),
    selected ? initial : undefined,
  );
};
