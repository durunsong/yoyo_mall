import { createHash } from 'node:crypto';
import type { CatalogTranslation, Prisma } from '@prisma/client';
import type { Locale } from '../i18n/locale';
import { resolveField } from '../i18n/publication';

export type Root = 'category' | 'product';
type Kind = Root | 'variant' | 'attribute' | 'image';
type Node = {
  id: string;
  category?: Node;
  parent?: Node | null;
  children?: Node[];
  products?: Node[];
  images?: Node[];
  variants?: Node[];
  variant?: Node | null;
  attributes?: Node[];
};
const labels = {
  product: {
    name: '商品名称',
    aliases: '搜索别名（仅用于检索）',
    shortDesc: '卖点',
    description: '商品描述',
    metaTitle: 'SEO 标题',
    metaDesc: 'SEO 描述',
  },
  category: { name: '分类名称', description: '分类描述' },
  variant: { name: '规格名称' },
  attribute: { name: '属性名', value: '属性值' },
  image: { alt: '图片替代文本' },
};
export function version(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
export function sourceRevision(original: string, source?: string) {
  return version(source ? [source, original] : original);
}
export function collectFields(kind: Kind, nodes: Node[]) {
  const fields: {
    resource: string;
    field: string;
    label: string;
    original: string;
    context: string;
    apply: (text: string) => void;
  }[] = [];
  function collect(kind: Kind, node: Node, context = '') {
    const data = node as Record<string, unknown>;
    const resource = `${kind}:${node.id}`;
    for (const [field, label] of Object.entries(labels[kind])) {
      if (!(field in data)) continue;
      const original = String(data[field] ?? '');
      fields.push({
        resource,
        field,
        label,
        original,
        context,
        apply: text => {
          data[field] = text;
        },
      });
    }
    if (node.parent) collect('category', node.parent);
    if (node.category) collect('category', node.category);
    node.children?.forEach(c => collect('category', c));
    node.products?.forEach(p => collect('product', p));
    node.images?.forEach((img, i) => collect('image', img, `图片 ${i + 1}`));
    if (node.variant) collect('variant', node.variant);
    node.variants?.forEach(v =>
      collect('variant', v, String((v as Record<string, unknown>).sku ?? '')),
    );
    node.attributes?.forEach(a => collect('attribute', a, context));
  }
  nodes.forEach(n => collect(kind, n));
  return fields;
}
export type CatalogField = ReturnType<typeof collectFields>[number];
export function indexTranslations(rows: CatalogTranslation[]) {
  const byField = new Map<string, Record<string, CatalogTranslation>>();
  for (const row of rows) {
    const key = `${row.resource}/${row.field}`;
    if (!byField.has(key)) byField.set(key, {});
    byField.get(key)![row.locale] = row;
  }
  return ({ resource, field, original }: CatalogField) => {
    const values = { ...byField.get(`${resource}/${field}`) };
    for (const row of Object.values(values)) {
      if (row.source && row.sourceVersion !== version(original))
        delete values[row.locale];
    }
    return values;
  };
}
export function applyTranslations(
  fields: CatalogField[],
  rows: CatalogTranslation[],
  target: Locale,
  fallback: Locale,
) {
  const lookup = indexTranslations(rows);
  for (const field of fields) {
    const result = resolveField({
      ...field,
      target,
      fallback,
      version: version(field.original),
      translations: lookup(field),
    });
    if (result.value && result.value !== field.original)
      field.apply(result.value);
  }
}
export async function editableFields(
  db: Prisma.TransactionClient,
  kind: Root,
  id: string,
) {
  const entity =
    kind === 'category'
      ? await db.category.findUnique({ where: { id } })
      : await db.product.findUnique({
          where: { id },
          include: {
            images: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
            variants: {
              include: { attributes: { orderBy: { id: 'asc' } } },
              orderBy: { id: 'asc' },
            },
          },
        });
  if (!entity)
    throw Object.assign(new Error('找不到商品或分类'), { status: 404 });
  // Search-only field: never attach aliases to public product records.
  if (kind === 'product') Object.assign(entity, { aliases: '' });
  return collectFields(kind, [entity]);
}
