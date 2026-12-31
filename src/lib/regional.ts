import { z } from 'zod';
import { localeCode } from './i18n/publication';
export const regionSchema = z
  .object({
    language: localeCode,
    format: localeCode,
    postalDigits: z.number().int().min(0).max(12),
    split: z.number().int().min(0).max(11),
    callingCode: z.string().regex(/^[1-9]\d{0,2}$/),
    trunk: z.boolean().optional(),
    domesticMin: z.number().int().min(7).max(15),
    domesticMax: z.number().int().min(7).max(15),
  })
  .strict()
  .refine(
    r =>
      r.domesticMax >= r.domesticMin && (!r.split || r.split < r.postalDigits),
  );
export type Region = z.infer<typeof regionSchema>;
export function region(raw: unknown) {
  return regionSchema.safeParse(raw).data;
}
export function regionalError(
  raw: unknown,
  address: { postalCode?: unknown; phone?: unknown },
) {
  if (raw == null) return;
  const rule = region(raw);
  if (!rule) return 'country';
  const postal = String(address.postalCode ?? '').trim();
  if (rule.postalDigits) {
    const digits = rule.split
      ? new RegExp(
          `^\\d{${rule.split}}-?\\d{${rule.postalDigits - rule.split}}$`,
        )
      : new RegExp(`^\\d{${rule.postalDigits}}$`);
    if (!digits.test(postal)) return 'postalCode';
  }
  const phone = String(address.phone ?? '').replace(/[ ()-]/g, '');
  if (!/^\+?\d{7,15}$/.test(phone)) return 'phone';
  const international = phone.startsWith('+');
  if (international && !phone.startsWith('+' + rule.callingCode))
    return 'phone';
  const length = international
    ? phone.length - rule.callingCode.length - 1
    : phone.length;
  if (
    length < rule.domesticMin - (international && rule.trunk ? 1 : 0) ||
    length > rule.domesticMax - (international && rule.trunk ? 1 : 0)
  )
    return 'phone';
}
export function marketLanguage(
  choice: string,
  available: string[],
  preferred: string,
) {
  return available.includes(choice)
    ? choice
    : available.includes(preferred)
      ? preferred
      : (available[0] ?? '');
}
export function regionalLocale(
  choice: string,
  market?: { languages?: string[]; defaultLanguage?: string },
) {
  return market?.languages?.length
    ? marketLanguage(choice, market.languages, market.defaultLanguage ?? '')
    : choice;
}
