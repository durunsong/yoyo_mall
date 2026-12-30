import { z } from 'zod';
import { editableTopics } from './support';
import { safeHomeUrl } from '@/lib/i18n/campaign';

const reserved = new Set<string>([
  ...editableTopics,
  'about',
  'account',
  'admin',
  'api',
  'auth',
  'cart',
  'categories',
  'checkout',
  'contact',
  'cookies',
  'deals',
  'disclaimer',
  'login',
  'locales',
  'careers',
  'newsletter',
  'news',
  'orders',
  'pages',
  'products',
  'support',
  'wishlist',
  'en-us',
  'zh-cn',
]);
export const pageInput = z
  .object({
    slug: z
      .string()
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .refine(slug => !reserved.has(slug)),
    locale: z.enum(['en-US', 'zh-CN']),
    scope: z.string().regex(/^(?:[A-Z]{2}|store)$/),
    title: z.string().trim().min(1).max(80),
    body: z.string().trim().min(1).max(20000),
    image: z
      .string()
      .trim()
      .max(1024)
      .refine(value => !value || Boolean(safeHomeUrl(value))),
    alt: z.string().trim().max(200),
    header: z.boolean(),
    footer: z.boolean(),
    order: z.number().int().min(0).max(9999),
  })
  .strict()
  .refine(page => !page.image || page.alt.length > 0);
export type PageInput = z.infer<typeof pageInput>;
export type PageLink = {
  id: string;
  href: string;
  name: string;
  header: boolean;
  footer: boolean;
};
type Published = Omit<PageInput, 'locale' | 'image' | 'alt' | 'body'> & {
  locale: string;
  id: string;
};
export function pageLinks(
  rows: Published[],
  country: string,
  locale: string,
): PageLink[] {
  const chosen = new Map<string, Published>();
  for (const row of rows) {
    if (
      row.locale !== locale ||
      (row.scope !== country && row.scope !== 'store')
    )
      continue;
    if (row.scope === country || !chosen.has(row.slug))
      chosen.set(row.slug, row);
  }
  return Array.from(chosen.values())
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
    .map(({ id, slug, title, header, footer }) => ({
      id,
      href: '/pages/' + slug,
      name: title,
      header,
      footer,
    }));
}
