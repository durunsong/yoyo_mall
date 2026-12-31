import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { isCheckoutAmount } from '@/lib/payments/stripe-transition';
const text = z.string().trim().min(1).max(255);
const count = z.number().int().min(0).max(2147483647);
const distinct = (values: string[]) =>
  new Set(values.map(v => v.toLowerCase())).size === values.length;
const variant = z
  .object({
    id: text.optional(),
    name: text,
    sku: text,
    price: z.number().positive().max(99999999.99).multipleOf(0.01),
    quantity: count,
    previousQuantity: count.nullable().optional(),
    lowStockThreshold: count,
    isActive: z.boolean(),
    image: z.string().min(1).nullable(),
    attributes: z
      .array(z.object({ name: text, value: text }).strict())
      .max(30)
      .refine(rows => distinct(rows.map(r => r.name))),
  })
  .strict();
export const operations = z
  .object({
    brand: z.string().trim().max(120),
    saleFrom: z.string().datetime().nullable(),
    saleUntil: z.string().datetime().nullable(),
    saleCountries: z
      .array(z.string().regex(/^[A-Z]{2}$/))
      .max(250)
      .refine(distinct),
    variants: z
      .array(variant)
      .max(250)
      .refine(
        rows =>
          distinct(rows.map(r => r.sku)) &&
          distinct(rows.flatMap(r => (r.id ? [r.id] : []))),
      ),
  })
  .strict()
  .refine(
    ({ saleFrom, saleUntil }) =>
      !saleFrom || !saleUntil || Date.parse(saleFrom) < Date.parse(saleUntil),
  );
export function forSale(
  country?: string,
  now = new Date(),
): Pick<Prisma.ProductWhereInput, 'status' | 'AND'> {
  return {
    status: 'PUBLISHED',
    AND: [
      { OR: [{ saleFrom: null }, { saleFrom: { lte: now } }] },
      { OR: [{ saleUntil: null }, { saleUntil: { gt: now } }] },
      {
        OR: [
          { saleCountries: { isEmpty: true } },
          ...(country ? [{ saleCountries: { has: country } }] : []),
        ],
      },
    ],
  };
}
type DB = Prisma.TransactionClient;
export async function writeOptions(
  tx: DB,
  product: {
    id: string;
    sku: string;
    currency: string;
    saleCountries: string[];
  },
  rows: z.infer<typeof variant>[],
) {
  const productId = product.id;
  const countries = product.saleCountries;
  if (
    countries.length &&
    (await tx.marketConfig.count({
      where: { countryCode: { in: countries }, salesEnabled: true },
    })) !== countries.length
  )
    throw Error('MARKET');
  const previous = await tx.productVariant.findMany({
    where: { productId },
    select: { id: true },
  });
  if (previous.some(p => !rows.some(row => row.id === p.id)))
    throw Error('STALE');
  if (
    !distinct([product.sku, ...rows.map(r => r.sku)]) ||
    (await tx.productVariant.findFirst({ where: { sku: product.sku } })) ||
    (await tx.product.findFirst({
      where: { sku: { in: rows.map(r => r.sku) } },
    }))
  )
    throw Error('SKU');
  const images = await tx.productImage.findMany({ where: { productId } });
  for (const [sortOrder, row] of rows.entries()) {
    const {
      id,
      attributes,
      quantity,
      previousQuantity,
      lowStockThreshold,
      image,
      ...data
    } = row;
    const existing = previous.find(v => v.id === id);
    if (id && (!existing || previousQuantity === undefined))
      throw Error('STALE');
    if (!isCheckoutAmount(data.price, product.currency)) throw Error('PRICE');
    const imageId = images.find(img => img.url === image)?.id ?? null;
    if (image && !imageId) throw Error('IMAGE');
    const values = { ...data, sortOrder, imageId };
    const item = id
      ? await tx.productVariant.update({
          where: { id, productId },
          data: values,
        })
      : await tx.productVariant.create({ data: { ...values, productId } });
    const variantId = item.id;
    await tx.variantAttribute.deleteMany({
      where: { variantId, name: { notIn: attributes.map(a => a.name) } },
    });
    for (const { name, value } of attributes)
      await tx.variantAttribute.upsert({
        where: { variantId_name: { variantId, name } },
        update: { value },
        create: { variantId, name, value },
      });
    await saveQuantity(
      tx,
      { variantId },
      quantity,
      lowStockThreshold,
      previousQuantity,
    );
  }
}
export async function saveQuantity(
  tx: DB,
  where: { variantId: string } | { productId: string },
  quantity?: number,
  lowStockThreshold?: number,
  previousQuantity?: number | null,
) {
  if (quantity === undefined && lowStockThreshold === undefined) return;
  const stock = await tx.inventory.findUnique({ where });
  if (
    previousQuantity !== undefined &&
    previousQuantity !== (stock?.quantity ?? null)
  )
    throw Error('STALE');
  if (!stock) {
    await tx.inventory.create({
      data: { ...where, quantity, lowStockThreshold },
    });
    return;
  }
  const { count } = await tx.inventory.updateMany({
    where: {
      id: stock.id,
      quantity: stock.quantity,
      ...(quantity !== undefined && { reservedQuantity: { lte: quantity } }),
    },
    data: { quantity, lowStockThreshold },
  });
  if (count !== 1) throw Error('HELD');
}
export function operationFailure(error: unknown) {
  const messages: Record<string, string> = {
    REVIEW_COPY: '请从编辑页预览已保存的多语言版本，再确认发布',
    CHECK_DRAFT: '请核对新 SKU，启用库存跟踪并为每个在售规格补充可售库存',
    HELD: '库存不得低于已预留量',
    MARKET: '请核对可售市场',
    IMAGE: '请选择本商品的图片',
    PRICE: '请核对规格价格与币种精度',
    SKU: 'SKU 已存在',
    P2002: 'SKU 或路径重复',
    P2025: '页面版本已变化，请刷新核对',
    STALE: '库存或规格已变化，请刷新核对',
    P2034: '库存发生变化，请重新核对',
  };
  const code =
    error instanceof Error
      ? 'code' in error
        ? String(error.code)
        : error.message
      : '';
  if (Object.hasOwn(messages, code))
    return Response.json(
      { success: false, error: code, message: messages[code] },
      { status: 409 },
    );
}
