import { z } from 'zod';
import type { Locale } from './locale';
import { resolveField } from './publication';

export function safeHomeUrl(value: unknown) {
  if (typeof value !== 'string') return;
  const url = value.trim();
  if (!url || /[\\\u0000-\u001f]/.test(url)) return;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (/^https:\/\/[^/\s]/.test(url) && URL.canParse(url)) return url;
}

export const labels = {
  title: '标题',
  subtitle: '副标题',
  buttonText: '按钮文字',
  description: '介绍',
  imageUrl: '图片地址',
  altText: '图片替代文本',
  content: '公告正文',
  shareTitle: '分享标题',
  shareSubtitle: '分享副标题',
  recommendationsTitle: '推荐标题',
  recommendationsSubtitle: '推荐副标题',
  reviewsTitle: '评价标题',
  reviewsSubtitle: '评价副标题',
};
export type CopyKey = keyof typeof labels;
export const fields = {
  banner: ['imageUrl', 'altText', 'buttonText'],
  announcement: ['title', 'content', 'imageUrl'],
  detail: [
    'shareTitle',
    'shareSubtitle',
    'recommendationsTitle',
    'recommendationsSubtitle',
    'reviewsTitle',
    'reviewsSubtitle',
  ],
  brand: ['description'],
  'product-section': ['title', 'subtitle', 'buttonText'],
  'category-nav': ['title'],
  'promo-banner': ['title', 'description', 'buttonText', 'imageUrl'],
  'brand-showcase': ['title', 'description', 'buttonText', 'imageUrl'],
  'content-cards': ['title', 'description', 'buttonText', 'imageUrl'],
} as const satisfies Record<string, readonly CopyKey[]>;
export type Copy = Partial<Record<CopyKey, string>>;
export type Translations = Partial<Record<Locale, Copy>>;
const values = z
  .record(z.string().trim().max(1000))
  .refine(
    record =>
      Object.keys(record).every(k => Object.hasOwn(labels, k)) &&
      (!record.imageUrl || !!safeHomeUrl(record.imageUrl)),
  );
export const translationsSchema = z
  .object({ 'en-US': values.optional(), 'zh-CN': values.optional() })
  .strict();

export function copyFor(
  translations: Translations,
  target: Locale,
  fallback: Locale,
): Copy {
  const copy: Copy = {};
  for (const key of Object.keys(labels) as CopyKey[]) {
    // Do not show the fallback market's graphic (it can contain text or a price).
    if (key === 'imageUrl') {
      const url = safeHomeUrl(translations[target]?.imageUrl);
      if (url) copy.imageUrl = url;
      continue;
    }
    const entry = (locale: Locale) => ({
      text: translations[locale]?.[key]?.trim() || '',
      published: true,
    });
    const { value } = resolveField({
      resource: 'campaign',
      field: key,
      target,
      fallback,
      version: 'current',
      translations: { [target]: entry(target), [fallback]: entry(fallback) },
    });
    if (value) copy[key] = value;
  }
  return copy;
}
