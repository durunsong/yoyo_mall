import { auth } from '@/lib/auth';
import { applyReturn } from '@/lib/server/order-returns';
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = (await auth())?.user;
  if (!user?.id)
    return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  return applyReturn(
    (await params).id,
    user.id,
    await request.json().catch(() => null),
  );
}
