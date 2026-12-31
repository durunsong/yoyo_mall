// The sidebar changes main's available width during its padding transition.
module.exports = page =>
  page.locator('main').evaluate(async main => {
    const frame = main.parentElement;
    frame.getBoundingClientRect();
    await Promise.all(
      frame.getAnimations().map(animation => animation.finished),
    );
  });
