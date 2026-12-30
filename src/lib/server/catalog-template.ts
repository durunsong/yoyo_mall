import { z } from 'zod';
import { priceEdit } from './market-prices';
import {
  isCheckoutAmount,
  SUPPORTED_CURRENCIES,
} from '@/lib/payments/stripe-transition';
import { collectFields } from './catalog-content';

const text = z.string().trim().min(1).max(255);
const optional = (max: number) =>
  z.preprocess(
    v => (v === null || (typeof v === 'string' && !v.trim()) ? undefined : v),
    z.string().max(max).optional(),
  );
const amount = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/);
const base = {
  name: text,
  sku: text,
  price: amount,
  comparePrice: optional(12),
};
const image = z
  .object({
    id: text,
    url: z
      .string()
      .url()
      .regex(/^https?:\/\//i),
    alt: optional(500),
  })
  .strict();
const variant = z
  .object({
    ...base,
    id: text,
    isActive: z.boolean(),
    imageId: text.nullish(),
    attributes: z
      .array(z.object({ id: text, name: text, value: text }).strict())
      .max(30),
  })
  .strict();
const translation = z
  .object({
    resource: text,
    field: text,
    locale: z.enum(['en-US', 'zh-CN']),
    text: optional(50000),
    published: z.boolean().optional(),
  })
  .strict();
const price = z
  .object({
    marketId: text,
    unit: text,
    currency: text,
    enabled: z.boolean(),
    price: optional(12),
    comparePrice: optional(12),
  })
  .strict();
const row = z
  .object({
    ...base,
    key: text,
    operation: z.enum(['create', 'update']),
    revision: text.optional(),
    categoryId: text,
    currency: text.refine(c => Object.hasOwn(SUPPORTED_CURRENCIES, c)),
    brand: optional(120),
    description: optional(50000),
    shortDesc: optional(500),
    metaTitle: optional(500),
    metaDesc: optional(500),
    saleCountries: z
      .array(z.string().regex(/^[A-Z]{2}$/))
      .max(250)
      .optional(),
    images: z.array(image).max(100),
    variants: z.array(variant).max(250),
    translations: z.array(translation).max(1000),
    prices: z.array(price).max(1000),
  })
  .strict();
export type TransferRow = z.infer<typeof row>;
export const template = z
  .object({
    version: z.literal(1),
    batch: z.string().uuid(),
    rows: z.array(z.unknown()).min(1).max(50),
  })
  .strict();
function check(r: TransferRow) {
  const seen = new Set<string>();
  function duplicate(key: string) {
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  }
  if (r.operation === 'update' && !r.revision) return 'revision';
  const units = new Set([`product:${r.key}`]);
  for (const [i, img] of r.images.entries())
    if (duplicate('image:' + img.id)) return `images.${i}.id`;
  for (const [i, u] of [r, ...r.variants].entries()) {
    const path = i ? `variants.${i - 1}.` : '';
    if (duplicate('sku:' + u.sku.toLowerCase())) return path + 'sku';
    if (!isCheckoutAmount(Number(u.price), r.currency) || Number(u.price) <= 0)
      return path + 'price';
    if (
      u.comparePrice &&
      (!amount.safeParse(u.comparePrice).success ||
        !isCheckoutAmount(Number(u.comparePrice), r.currency) ||
        Number(u.comparePrice) <= Number(u.price))
    )
      return path + 'comparePrice';
    if ('id' in u) {
      if (duplicate('variant:' + u.id)) return path + 'id';
      units.add(`variant:${u.id}`);
      if (u.imageId && !seen.has('image:' + u.imageId)) return path + 'imageId';
      for (const [j, a] of u.attributes.entries())
        if (
          duplicate('attribute:' + a.id) ||
          duplicate(JSON.stringify([u.id, a.name.toLowerCase()]))
        )
          return path + `attributes.${j}`;
    }
  }
  const graph = {
    description: '',
    shortDesc: '',
    metaTitle: '',
    metaDesc: '',
    ...r,
    id: r.key,
    aliases: '',
    images: r.images.map(i => ({ alt: '', ...i })),
  };
  const fields = collectFields('product', [graph]);
  const allowed = new Set(
    fields.map(f => JSON.stringify([f.resource, f.field])),
  );
  for (const [i, t] of r.translations.entries()) {
    if (
      !allowed.has(JSON.stringify([t.resource, t.field])) ||
      duplicate(JSON.stringify([t.resource, t.field, t.locale]))
    )
      return `translations.${i}.resource`;
    if (t.field !== 'description' && (t.text?.length ?? 0) > 500)
      return `translations.${i}.text`;
  }
  for (const [i, p] of r.prices.entries()) {
    if (
      !units.has(p.unit) ||
      duplicate(JSON.stringify([p.marketId, p.currency, p.unit]))
    )
      return `prices.${i}.unit`;
    if (
      !priceEdit.safeParse({
        ...p,
        price: p.price ?? null,
        comparePrice: p.comparePrice ?? null,
        productId: r.key,
        revision: 0,
      }).success
    )
      return `prices.${i}.price`;
  }
}
export function readRows(rows: unknown[]) {
  const parsed = rows.map(raw => row.safeParse(raw));
  const counts = new Map<string, number>();
  for (const v of parsed)
    if (v.success) {
      for (const key of [
        'id:' + v.data.key,
        ...[v.data, ...v.data.variants].map(u => 'sku:' + u.sku.toLowerCase()),
      ])
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  return parsed.map((v): { data?: TransferRow; error?: string } => {
    if (!v.success) return { error: v.error.issues[0].path.join('.') || 'row' };
    const data = v.data;
    let error = check(data);
    if (!error && counts.get('id:' + data.key)! > 1) error = 'key';
    if (!error) {
      const i = [data, ...data.variants].findIndex(
        u => counts.get('sku:' + u.sku.toLowerCase())! > 1,
      );
      if (i >= 0) error = i ? `variants.${i - 1}.sku` : 'sku';
    }
    return { data, error };
  });
}
