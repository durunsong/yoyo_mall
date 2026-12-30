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
export type PromptItem = z.infer<typeof itemSchema>;
function aliases(i: PromptItem) {
  return [i.zhAliases, i.enAliases]
    .flatMap(t => t.toLowerCase().split(/[,，\n]/))
    .map(v => v.trim())
    .filter(Boolean);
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
    const active = config.items.filter(i => i.enabled && !i.recommend);
    return active.every((i, index) =>
      active
        .slice(index + 1)
        .every(
          j =>
            (i.country && j.country && i.country !== j.country) ||
            !aliases(i).some(t => aliases(j).includes(t)),
        ),
    );
  });
export type PromptConfig = z.infer<typeof configSchema>;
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
  const lang = locale === 'zh-CN' ? 'zh' : 'en';
  return {
    ...(config.suggestions ? { suggestions: true } : {}),
    placeholder: config[lang],
    items: config.items
      .filter(
        i =>
          i.enabled &&
          i[lang] &&
          (!i.country || i.country === country) &&
          !!i.recommend === (mode === 'recommend'),
      )
      .filter(
        i =>
          mode !== 'prefix' ||
          [i[lang], ...aliases(i)].some(t =>
            t.toLowerCase().startsWith(term.toLowerCase()),
          ),
      )
      .sort((a, b) => a.order - b.order)
      .map(i => ({
        label: i[lang],
        href:
          i.kind === 'product'
            ? `/products/${i.target}`
            : i.kind === 'category'
              ? `/products?category=${i.target}`
              : buildProductSearchHref(i.target),
      })),
  };
}
export type PublicPrompts = ReturnType<typeof presentPrompts>;
