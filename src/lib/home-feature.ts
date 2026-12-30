import { z } from 'zod';
import { safeHomeUrl } from './i18n/campaign';

export const featureType = z.enum([
  'promo-banner',
  'brand-showcase',
  'content-cards',
]);
// Only catalog destinations can be checked for visibility in the shopper's market.
export function destination(link: string) {
  if (link === '/products') return { kind: 'catalog', id: '' } as const;
  const match = /^\/products(\/|\?category=)([A-Za-z0-9_-]{1,128})$/.exec(link);
  if (match)
    return {
      kind: match[1] === '/' ? 'product' : 'category',
      id: match[2],
    } as const;
}
const text = z.string().trim().max(1000);
export const featureConfig = z.object({
  confirmed: z.literal(true),
  title: text.min(1),
  description: text.optional(),
  buttonText: text.optional(),
  imageUrl: text.optional().transform(safeHomeUrl),
  linkUrl: text.refine(link => Boolean(destination(link))),
});
export type Feature = z.infer<typeof featureConfig>;
