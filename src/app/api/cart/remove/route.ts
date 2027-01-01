import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { conflict, writeCart } from '@/lib/cart/write';

const selection = z.object({
  items: z.array(z.object({
    id: z.string().min(1).max(128),
    quantity: z.number().int().positive(),
  })).min(1).max(1000),
});

export async function POST(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ success: false }, { status: 401 });
  const result = selection.safeParse(await request.json().catch(() => null));
  if (!result.success) return NextResponse.json({ success: false }, { status: 400 });

  const changed = new Error('Cart changed');
  try {
    const { items } = result.data;
    return await writeCart(userId, async tx => {
      const deleted = await tx.cartItem.deleteMany({ where: { userId, OR: items } });
      // Throw, rather than return a conflict, to roll back partial matches.
      if (deleted.count !== items.length) throw changed;
      return NextResponse.json({ success: true });
    });
  } catch (error) {
    if (error === changed) return conflict();
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
