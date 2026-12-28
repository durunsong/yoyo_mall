import type { OrderItem, Prisma } from '@prisma/client';

export class ReservationConflict extends Error {
  constructor(public readonly code: 'INVENTORY_CONFLICT' | 'RESERVATION_REVIEW_REQUIRED') {
    super(code === 'INVENTORY_CONFLICT' ? '库存状态冲突，订单未更新' : '历史订单预留归属不明，需人工核对');
  }
}

type Tx = Prisma.TransactionClient;

export function requiresHold(product: { trackInventory: boolean; allowOutOfStock: boolean }) {
  return product.trackInventory && !product.allowOutOfStock;
}

export class StockUnavailable extends Error {
  constructor(public readonly code: 'PRODUCT_NOT_AVAILABLE' | 'INSUFFICIENT_STOCK') {
    super(code);
  }
}

export async function reserveLine(tx: Tx, item: { productId: string; variantId?: string; quantity: number }) {
  const product = await tx.product.findUnique({
    where: {
      id: item.productId,
      ...(item.variantId && { variants: { some: { id: item.variantId, isActive: true } } }),
    },
    select: { trackInventory: true, allowOutOfStock: true, status: true },
  });
  if (product?.status !== 'PUBLISHED') throw new StockUnavailable('PRODUCT_NOT_AVAILABLE');
  if (!requiresHold(product)) {
    return { reservationInventoryId: null, reservedUnits: 0, reservationStatus: 'NONE' as const };
  }
  const stock = await tx.inventory.findUnique({
    where: item.variantId ? { variantId: item.variantId } : { productId: item.productId },
    select: { id: true, reservedQuantity: true },
  });
  if (!stock) throw new StockUnavailable('INSUFFICIENT_STOCK');
  const reserved = await tx.inventory.updateMany({
    where: {
      id: stock.id, reservedQuantity: stock.reservedQuantity,
      quantity: { gte: stock.reservedQuantity + item.quantity },
    },
    data: { reservedQuantity: { increment: item.quantity } },
  });
  if (reserved.count !== 1) throw new StockUnavailable('INSUFFICIENT_STOCK');
  return { reservationInventoryId: stock.id, reservedUnits: item.quantity, reservationStatus: 'HELD' as const };
}

// Invoke in the same transaction as the payment and order status changes.
export async function settleReservations(tx: Tx, lines: OrderItem[], action: 'COMMIT' | 'RELEASE') {
  const commit = action === 'COMMIT';
  for (const line of lines) {
    const { reservationStatus, reservedUnits, reservationInventoryId } = line;
    if (reservationStatus === 'NONE' && reservedUnits === 0 && !reservationInventoryId) continue;
    if (reservationStatus === null || reservedUnits === null || !reservationInventoryId) {
      throw new ReservationConflict('RESERVATION_REVIEW_REQUIRED');
    }
    if (reservationStatus !== 'HELD' || reservedUnits <= 0 || reservedUnits !== line.quantity) {
      throw new ReservationConflict('INVENTORY_CONFLICT');
    }
    const claimed = await tx.orderItem.updateMany({
      where: { id: line.id, reservationStatus: 'HELD', reservationInventoryId, reservedUnits },
      data: { reservationStatus: commit ? 'COMMITTED' : 'RELEASED' },
    });
    if (claimed.count !== 1) throw new ReservationConflict('INVENTORY_CONFLICT');
    const stock = await tx.inventory.updateMany({
      where: {
        id: reservationInventoryId, reservedQuantity: { gte: reservedUnits },
        ...(commit ? { quantity: { gte: reservedUnits } } : {}),
      },
      data: {
        reservedQuantity: { decrement: reservedUnits },
        ...(commit ? { quantity: { decrement: reservedUnits } } : {}),
      },
    });
    if (stock.count !== 1) throw new ReservationConflict('INVENTORY_CONFLICT');
  }
}
