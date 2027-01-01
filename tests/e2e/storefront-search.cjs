// Desktop search is always present; mobile opens the focused field on demand.
async function openSearch(page) {
  const input = page.locator('header form[role=search]:visible input');
  if (page.viewportSize().width < 1024 && !(await input.isVisible())) {
    await page
      .locator('header button[aria-expanded]')
      .filter({ visible: true })
      .and(page.getByRole('button', { name: /^(搜索|Search)$/ }))
      .click();
  }
  await input.waitFor();
  return input;
}

async function openFilters(page) {
  await page
    .locator('main')
    .getByRole('button', { name: /^(筛选|Filter)$/ })
    .click();
  const sheet = page.getByRole('dialog', { name: /^(筛选|Filter)$/ });
  await sheet.waitFor();
  return sheet;
}

module.exports = { openSearch, openFilters };
