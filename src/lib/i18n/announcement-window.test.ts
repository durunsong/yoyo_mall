import { inWindow, windowInput } from './announcement-window';
test('unscheduled legacy announcements remain active; a UTC schedule includes its start but not its end', () => {
  const startsAt = new Date('2026-01-01T00:00:00Z'),
    endsAt = new Date('2027-01-01T00:00:00Z');
  expect(inWindow({}, startsAt)).toBe(true);
  expect(inWindow({ startsAt, endsAt }, startsAt)).toBe(true);
  expect(inWindow({ startsAt, endsAt }, endsAt)).toBe(false);
  expect(() =>
    windowInput({
      startsAt: endsAt.toISOString(),
      endsAt: startsAt.toISOString(),
    }),
  ).toThrow();
  expect(() => windowInput({ endsAt: null })).toThrow();
});
