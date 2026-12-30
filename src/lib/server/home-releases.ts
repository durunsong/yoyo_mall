import { z } from 'zod';

export const releaseWindow = z
  .object({
    startsAt: z
      .string()
      .datetime()
      .transform(value => new Date(value)),
    endsAt: z
      .string()
      .datetime()
      .transform(value => new Date(value)),
  })
  .refine(({ startsAt, endsAt }) => startsAt < endsAt);

type Window = {
  scope: string;
  startsAt: Date;
  endsAt: Date;
  publishedAt: Date | null;
  withdrawnAt: Date | null;
};
export function chooseHomeRelease<T extends Window>(
  rows: T[],
  country: string,
  now: Date,
) {
  const live = rows.filter(
    row =>
      row.publishedAt &&
      row.publishedAt <= now &&
      !row.withdrawnAt &&
      row.startsAt <= now &&
      now < row.endsAt,
  );
  return (
    live.find(row => row.scope === country) ??
    live.find(row => row.scope === 'store')
  );
}
