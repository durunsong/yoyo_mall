import { z } from 'zod';
import { isLocale, resolveLocale, type Locale } from './locale';

export const languageEntries = z
  .array(
    z
      .object({
        code: z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/),
        siteName: z.string().trim().max(100).optional(),
        description: z.string().max(500).optional(),
        state: z.enum(['published', 'draft', 'disabled']),
      })
      .strict(),
  )
  .min(1)
  .max(100);
export type Entry = z.infer<typeof languageEntries>[number];
const initial: Entry[] = [
  { code: 'zh-CN', state: 'published' },
  { code: 'en-US', state: 'published' },
];

export function legacyLocale(code?: string) {
  if (/^zh(?:[-_]cn)?$/i.test(code ?? '')) return 'zh-CN';
  if (/^en(?:[-_]us)?$/i.test(code ?? '')) return 'en-US';
  return code;
}

export function directory(raw: unknown, preferred?: string) {
  const parsed = languageEntries.safeParse(raw);
  const entries = parsed.success ? parsed.data : initial;
  const available = entries
    .filter(e => e.state === 'published')
    .map(e => e.code)
    .filter(isLocale);
  const defaultLanguage = resolveLocale(
    undefined,
    undefined,
    legacyLocale(preferred),
    available,
  );
  return { entries, available, defaultLanguage };
}

export async function validDirectory(
  raw: unknown,
  preferred: unknown,
  ready: (locale: Locale) => Promise<boolean>,
) {
  const result = languageEntries.safeParse(raw);
  if (!result.success || !isLocale(preferred)) return false;
  const entries = result.data;
  if (new Set(entries.map(e => legacyLocale(e.code))).size !== entries.length)
    return false;
  if (!entries.some(e => e.code === preferred && e.state === 'published'))
    return false;
  for (const entry of entries) {
    if (entry.state !== 'published') continue;
    if (!isLocale(entry.code) || !(await ready(entry.code))) return false;
  }
  return true;
}

export type FieldInput = {
  resource: string;
  field: string;
  target: Locale;
  fallback: Locale;
  version: string;
  original?: string | null;
  originalLanguage?: Locale | null;
  originalApproved?: boolean;
  translations: Partial<
    Record<Locale, { text: string; published: boolean; approved?: boolean }>
  >;
  required?: boolean;
  policy?: boolean;
};

export function resolveField(input: FieldInput) {
  const { resource, field, target, version } = input;
  const result = (value: string | null, language: Locale | null) => ({
    resource,
    field,
    target,
    version,
    value,
    language,
    missing: !value || language !== target,
  });
  for (const language of [target, input.fallback]) {
    const translation = input.translations[language];
    if (!translation?.published || !translation.text.trim()) continue;
    if (input.policy && !translation.approved) continue;
    return result(translation.text, language);
  }
  if (!input.original?.trim() || (input.policy && !input.originalApproved))
    return result(null, null);
  return result(input.original, input.originalLanguage ?? null);
}

export function hasFieldValue(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

// A report is a snapshot, not a hit counter. A re-publication replaces the previous field.
export function translationReport(inputs: FieldInput[]) {
  const current = new Map<string, FieldInput>();
  for (const input of inputs) {
    const { resource, field, target, version } = input;
    current.set(JSON.stringify([resource, field, target, version]), input);
  }
  const rows = [...current.values()];
  const fields = rows.map(resolveField);
  return {
    fields,
    missing: fields.filter(f => f.missing),
    blocked: fields.filter((f, i) => rows[i].required && !hasFieldValue(f.value)),
  };
}

export function describeStore(
  catalog: ReturnType<typeof directory>,
  original?: string | null,
  key: 'description' | 'siteName' = 'description',
) {
  const translations = Object.fromEntries(
    catalog.entries.map(e => [
      e.code,
      { text: e[key] ?? '', published: e.state === 'published' },
    ]),
  );
  return translationReport(
    catalog.available.map(target => ({
      resource: 'settings:global',
      field: key === 'description' ? 'siteDescription' : 'siteName',
      target,
      fallback: catalog.defaultLanguage,
      version: original ?? '',
      original,
      translations,
    })),
  );
}
