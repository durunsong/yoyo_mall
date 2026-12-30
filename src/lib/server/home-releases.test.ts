import { releaseWindow, chooseHomeRelease } from './home-releases';

test('only published versions in [start,end) can replace the store, never a draft or another market', () => {
  const startsAt = new Date('2026-01-01T00:00:00Z');
  const endsAt = new Date('2026-01-02T00:00:00Z');
  const store = {
    scope: 'store',
    startsAt: new Date(0),
    endsAt,
    publishedAt: new Date(0),
    withdrawnAt: null,
  };
  const us = { ...store, scope: 'US', startsAt };
  const rows = [
    store,
    { ...us, publishedAt: null },
    { ...us, withdrawnAt: startsAt },
    us,
  ];
  expect(chooseHomeRelease(rows, 'US', new Date(+startsAt - 1))).toBe(store);
  expect(chooseHomeRelease(rows, 'US', startsAt)).toBe(us);
  expect(chooseHomeRelease(rows, 'GB', startsAt)).toBe(store);
  expect(chooseHomeRelease(rows, 'US', endsAt)).toBeUndefined();
  expect(
    releaseWindow.safeParse({
      startsAt: endsAt.toISOString(),
      endsAt: startsAt.toISOString(),
    }).success,
  ).toBe(false);
});
