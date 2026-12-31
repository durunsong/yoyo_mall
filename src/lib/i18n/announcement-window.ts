import { z } from 'zod';
const date = z
  .string()
  .datetime()
  .transform(v => new Date(v))
  .nullable()
  .optional();
const windowSchema = z
  .object({ startsAt: date, endsAt: date })
  .refine(
    ({ startsAt, endsAt }) =>
      (startsAt === undefined && endsAt === undefined) ||
      (startsAt === null && endsAt === null) ||
      (!!startsAt && !!endsAt && startsAt < endsAt),
    { message: '请同时填写公告起止时间，结束时间必须晚于开始时间' },
  );
export const windowInput = (data: unknown) => windowSchema.parse(data);
export function inWindow(
  { startsAt, endsAt }: { startsAt?: Date | null; endsAt?: Date | null },
  now: Date,
) {
  return (!startsAt || startsAt <= now) && (!endsAt || endsAt > now);
}
