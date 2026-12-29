import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';

// Only an absent relation/column indicates an incomplete rollout. Other failures
// must retain their own handling, especially transaction and stock conflicts.
export function missingCheckoutSchema(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === 'P2021' || error.code === 'P2022');
}

export function checkoutPaused() {
  return NextResponse.json(
    { success: false, error: 'CHECKOUT_PAUSED' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  );
}
