import { z } from 'zod';
import type { Locale } from '@/lib/i18n/locale';
import { buildProductSearchHref } from './query';

const label = z.string().trim().max(80);
const itemSchema = z
  .object({
    id: z
      .string()
      .uuid()
      .or(z.string().regex(/^[a-f0-9]{64}$/))
      .optional(),
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    recommend: z.boolean().optional(),
    kind: z.enum(['product', 'category', 'keyword']),
    target: z.string().trim().min(1).max(128),
    enabled: z.boolean(),
    order: z.number().int().min(0).max(9999),
    zh: label,
    en: label,
    zhAliases: z.string().trim().max(256),
    enAliases: z.string().trim().max(256),
  })
  .strict()
  .refine(
    i =>
      (i.en || i.zh) &&
      (!i.recommend || i.kind !== 'keyword') &&
      (i.kind === 'keyword' ||
        (i.target !== 'all' && /^[a-zA-Z0-9_-]+$/.test(i.target))),
  );
export type PromptItem = z.infer<typeof itemSchema> & {
  localized?: Record<string, { label?: string; aliases?: string }>;
};
function aliases(i: PromptItem) {
  return [
    i.zhAliases,
    i.enAliases,
    ...Object.values(i.localized ?? {}).map(v => v.aliases ?? ''),
  ]
    .flatMap(t => t.toLowerCase().split(/[,，\n]/))
    .map(v => v.trim())
    .filter(Boolean);
}
export function ambiguous(items: PromptItem[]) {
  const active = items.filter(i => i.enabled && !i.recommend);
  return active.some((i, index) =>
    active
      .slice(index + 1)
      .some(
        j =>
          (!i.country || !j.country || i.country === j.country) &&
          aliases(i).some(t => aliases(j).includes(t)),
      ),
  );
}
export const configSchema = z
  .object({
    suggestions: z.boolean().optional(),
    zh: label,
    en: label,
    items: z.array(itemSchema).max(30),
  })
  .strict()
  .refine(config => {
    const ids = config.items.flatMap(i => (i.id ? [i.id] : []));
    if (new Set(ids).size !== ids.length) return false;
    return !ambiguous(config.items);
  });
// Historical rows marked keywords as recommendations. Repair reads only;
// new editor submissions must still bind recommendations to a real target.
export const storedPromptSchema = z.preprocess(raw => {
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('items' in raw) ||
    !Array.isArray(raw.items)
  )
    return raw;
  return {
    ...raw,
    items: raw.items.map(item =>
      item?.kind === 'keyword' && item.recommend === true
        ? { ...item, recommend: false }
        : item,
    ),
  };
}, configSchema);
// Only the server can attach reviewed projections. The legacy write schema stays strict.
export type PromptConfig = Omit<z.infer<typeof configSchema>, 'items'> & {
  items: PromptItem[];
  localized?: Record<string, { placeholder?: string }>;
};
export const emptyPrompts: PromptConfig = { zh: '', en: '', items: [] };
export function matchingAlias(
  config: PromptConfig,
  term: string,
  country?: string,
) {
  return config.items.find(
    i =>
      i.enabled &&
      !i.recommend &&
      (!i.country || i.country === country) &&
      aliases(i).includes(term.trim().toLowerCase()),
  );
}
export function presentPrompts(
  config: PromptConfig,
  locale: Locale,
  country?: string,
  mode: 'hot' | 'recommend' | 'prefix' = 'hot',
  term = '',
) {
  const lang = locale === 'zh-CN' ? 'zh' : locale === 'en-US' ? 'en' : null;
  const text = (i: PromptItem) =>
    lang ? i[lang] : (i.localized?.[locale]?.label ?? '');
  return {
    ...(config.suggestions ? { suggestions: true } : {}),
    placeholder: lang
      ? config[lang]
      : (config.localized?.[locale]?.placeholder ?? ''),
    items: config.items
      .filter(
        i =>
          i.enabled &&
          text(i) &&
          (!i.country || i.country === country) &&
          !!i.recommend === (mode === 'recommend'),
      )
      .filter(
        i =>
          mode !== 'prefix' ||
          [text(i), ...aliases(i)].some(t =>
            t.toLowerCase().startsWith(term.toLowerCase()),
          ),
      )
      .sort((a, b) => a.order - b.order)
      .map(i => ({
        label: text(i),
        href:
          i.kind === 'product'
            ? `/products/${i.target}`
            : i.kind === 'category'
              ? `/products?category=${i.target}`
              : buildProductSearchHref(
                  matchingAlias(config, text(i), country) === i
                    ? text(i)
                    : i.target,
                ),
      })),
  };
}
export type PublicPrompts = ReturnType<typeof presentPrompts>;
