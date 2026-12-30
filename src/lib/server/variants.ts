import type { Prisma } from '@prisma/client';
import { requiresHold } from '@/lib/payments/reservations';

export const optionQuery = (imageId: boolean) => ({
  where: { isActive: true },
  orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  select: {
    id: true, name: true, sku: true, price: true, comparePrice: true, imageId,
    inventory: true,
    attributes: { select: { id: true, name: true, value: true } },
  },
} satisfies Prisma.ProductVariantFindManyArgs);

type Option = Prisma.ProductVariantGetPayload<ReturnType<typeof optionQuery>>;
export function productOptions(product: {
  variants: Option[];
  trackInventory: boolean;
  allowOutOfStock: boolean;
  _count: { variants: number };
}) {
  const variants = product.variants.map(v => {
    const available = v.inventory
      ? Math.max(0, v.inventory.quantity - v.inventory.reservedQuantity)
      : 0;
    return {
      id: v.id,
      name: v.name,
      sku: v.sku,
      price: Number(v.price),
      imageId: v.imageId ?? null,
      comparePrice: v.comparePrice?.toNumber() ?? null,
      attributes: v.attributes.map(({ name, value }) => ({ name, value })),
      availableQuantity: available,
      inStock: !requiresHold(product) || available > 0,
      isLowStock:
        requiresHold(product) &&
        available > 0 &&
        available <= (v.inventory?.lowStockThreshold ?? 0),
    };
  });
  return { variants, requiresVariant: product._count.variants > 0 };
}

// Only a verified image on the same product may override its default image.
export function optionImage(
  images: { id: string; url: string }[],
  imageId?: string | null,
) {
  return images.find(image => image.id === imageId)?.url ?? images[0]?.url;
}
