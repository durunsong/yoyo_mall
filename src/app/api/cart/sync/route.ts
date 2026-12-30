import { forSale } from '@/lib/server/product-operations';
import { cartPrices, cartSelection } from '@/lib/server/cart-pricing';
import { preferenceKeys } from '@/lib/shopping-preferences';
import { localizeCatalog, shoppingLanguage } from '@/lib/server/localize-catalog';
import { checkoutPaused, missingCheckoutSchema } from '@/lib/server/checkout-availability';
import { storefrontFields } from '@/lib/server/storefront-fields';
import { optionImage } from '@/lib/server/variants';
import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { availableUnits, conflict, writeCart } from '@/lib/cart/write';
import { requiresHold } from '@/lib/payments/reservations';
import { prisma } from '@/lib/prisma';

const line = z
  .object({
    id: z.string().optional(),
    productId: z.string().optional(),
    variantId: z.string().min(1).nullish(),
    quantity: z.number().int().min(1).max(100),
  })
  .transform(({ id, productId, variantId, quantity }) => ({
    productId: productId ?? id ?? '',
    variantId: variantId ?? null,
    quantity,
  }));
const schema = z.object({
  items: z.array(line).min(1),
  batchId: z.string().uuid().optional(),
  preview: z.boolean().optional(),
  confirmation: z.string().optional(),
});
type Lines = z.infer<typeof schema>['items'];
const digest = (data: unknown) =>
  createHash('sha256').update(JSON.stringify(data)).digest('hex');

async function review(
  db: Prisma.TransactionClient,
  items: Lines,
  imageId: boolean,
  selection: string,
  userId?: string,
  language?: Parameters<typeof localizeCatalog>[3],
) {
  const products = await db.product.findMany({
    where: { id: { in: items.map(i => i.productId) }, ...forSale(selection.split('.')[0]) },
    select: {
      id: true, name: true, currency: true, price: true, trackInventory: true, allowOutOfStock: true,
      images: { orderBy: { sortOrder: 'asc' } }, _count: { select: { variants: true } },
      inventory: true,
      variants: { where: { isActive: true }, select: { id: true, name: true, price: true, imageId, inventory: true } },
    },
  });
  await localizeCatalog('product', products, db, language);
  const existing = userId
    ? await db.cartItem.findMany({ where: { userId } })
    : [];
  const priced = selection ? await cartPrices(db, items, selection) : null;
  return items.map((item, index) => {
    const line = priced?.lines[index];
    const product = products.find(p => p.id === item.productId);
    const variant = product?.variants.find(v => v.id === item.variantId);
    const current =
      existing.find(
        r => r.productId === item.productId && r.variantId === item.variantId,
      )?.quantity ?? 0;
    if (!product || (item.variantId ? !variant : product._count.variants > 0))
      return {
        ...item,
        available: 0,
        current,
        name: item.productId,
        price: 0,
        currency: undefined,
        image: '',
      };
    const limit = requiresHold(product)
      ? availableUnits(variant ? variant.inventory : product.inventory)
      : 100;
    return {
      ...item,
      name: variant ? `${product.name} · ${variant.name}` : product.name,
      currency: line ? line.currency : product.currency,
      price: line ? line.price : Number(variant?.price ?? product.price),
      unavailable: line?.unavailable,
      image: optionImage(product.images, variant?.imageId) ?? '',
      current,
      available: line?.unavailable ? 0 : Math.max(0, Math.min(100, limit) - current),
    };
  });
}

export async function POST(request: NextRequest) {
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return NextResponse.json(
      { success: false, error: 'INVALID_DRAFT' },
      { status: 400 },
    );
  const { items, batchId, preview, confirmation } = input.data;
  const keys = new Set(
    items.map(i => JSON.stringify([i.productId, i.variantId])),
  );
  if (keys.size !== items.length || items.some(i => !i.productId))
    return conflict();
  if (preview)
    return NextResponse.json({
      state: 'review',
      items: await review(prisma, items, (await storefrontFields()).variant.imageId, cartSelection(request, null)),
    });
  const userId = (await auth())?.user?.id;
  if (!userId)
    return NextResponse.json(
      { success: false, error: 'UNAUTHORIZED' },
      { status: 401 },
    );
  const { variant } = await storefrontFields();
  // Resolve before writeCart takes the lock and borrows a transaction connection.
  const language = await shoppingLanguage(
    request.cookies?.get(preferenceKeys(userId).locale)?.value ?? request.cookies?.get('locale')?.value,
    request.headers?.get('accept-language'),
  );
  const selection = digest(items);
  const result = () =>
    NextResponse.json({ success: true, state: 'merged', batchId });
  return writeCart(userId, async tx => {
    if (batchId) {
      const receipt = await tx.cartMerge.findUnique({ where: { batchId } });
      if (receipt)
        return receipt.userId === userId && receipt.selection === selection
          ? result()
          : conflict();
      if (process.env.PAUSE_GUEST_CART_MERGE === '1')
        return NextResponse.json({ error: 'PAUSED' }, { status: 503 });
    }
    const rows = await review(tx, items, variant.imageId, cartSelection(request, userId), userId, language);
    // Switching languages is not a change in SKU, quantity, price or availability.
    const version = digest([userId, batchId, cartSelection(request, userId), rows.map(row => [row.productId, row.variantId,
      row.quantity, row.current, row.available, row.price, row.currency])]);
    if (
      rows.some(r => r.quantity > r.available) ||
      (batchId && confirmation !== version)
    ) {
      return NextResponse.json(
        { success: false, state: 'review', version, items: rows },
        { status: batchId ? 200 : 409 },
      );
    }
    // Legacy authenticated sync remains available. New drafts always carry a receipt ID.
    if (batchId)
      await tx.cartMerge.create({ data: { batchId, userId, selection } });
    for (const { productId, variantId, quantity, current } of rows) {
      const key = { userId, productId, variantId };
      if (current)
        await tx.cartItem.updateMany({
          where: key,
          data: { quantity: { increment: quantity } },
        });
      else await tx.cartItem.create({ data: { ...key, quantity } });
    }
    return result();
  }).catch(error => {
    if (batchId && missingCheckoutSchema(error)) return checkoutPaused();
    throw error;
  });
}
