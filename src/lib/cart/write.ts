import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export function availableUnits(inventory: { quantity: number; reservedQuantity: number } | null) {
  return inventory ? Math.max(0, inventory.quantity - inventory.reservedQuantity) : 0;
}

export function conflict() {
  return NextResponse.json(
    { success: false, error: 'CART_CHANGED', message: '购物车已变化，请刷新后重试' },
    { status: 409 },
  );
}

// Serialize even first-time inserts, when there is no cart row to lock yet.
export async function writeCart(userId: string, write: (tx: Prisma.TransactionClient) => Promise<Response>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
        return write(tx);
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) ||
          !['P2002', 'P2034'].includes(error.code)) throw error;
      if (attempt >= 2) return conflict();
    }
  }
}
