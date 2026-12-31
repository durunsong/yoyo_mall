import type { TranslationDictionary } from './dictionary';

type Bundle = Record<string, TranslationDictionary>;
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const token = /\{\{\w+\}\}/g;
const variables = (text: string) => (text.match(token) ?? []).sort().join('|');

// Walk the trusted reference, never arbitrary paths supplied by the upload.
export function validatePack(reference: Bundle, input: unknown) {
  const errors: string[] = [],
    missing: string[] = [];
  let covered = 0,
    total = 0;
  function visit(
    base: TranslationDictionary,
    raw: unknown,
    path: string,
  ): TranslationDictionary {
    const data = object(raw) ? raw : {};
    if (!object(raw) && (raw !== undefined || !path)) errors.push(path || '$');
    for (const key of Object.keys(data))
      if (!Object.hasOwn(base, key)) errors.push(path + key);
    return Object.fromEntries(
      Object.entries(base).map(([key, value]) => {
        const name = path + key;
        const item = Object.hasOwn(data, key) ? data[key] : undefined;
        if (typeof value !== 'string')
          return [key, visit(value, item, name + '.')];
        total++;
        if (item === undefined || (typeof item === 'string' && !item.trim())) {
          missing.push(name);
          if (/^(checkout|cart|auth|orders|error)\./.test(name))
            errors.push(name);
        } else if (
          typeof item !== 'string' ||
          item.length > 5000 ||
          /[<>\u0000]/.test(item) ||
          /[{}]/.test(item.replace(token, '')) ||
          variables(value) !== variables(item)
        ) {
          errors.push(name);
        } else {
          covered++;
          return [key, item];
        }
        return [key, value];
      }),
    );
  }
  const dictionaries: Bundle = visit(reference, input, '');
  if (!covered) errors.push('$');
  return { errors, missing, covered, total, dictionaries };
}

// Paths come exclusively from the trusted baseline walk above. Keep the
// cached version pristine when a store changes its fallback language.
export function fillMissing(bundle: Bundle, fallback: Bundle, paths: string[]) {
  const output = structuredClone(bundle);
  for (const path of paths) {
    const parts = path.split('.');
    const key = parts.pop()!;
    const read = (source: TranslationDictionary) =>
      parts.reduce((node, part) => node?.[part], source);
    const value = read(fallback)?.[key];
    if (typeof value === 'string' && value.trim()) read(output)[key] = value;
  }
  return output;
}
