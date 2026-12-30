import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/admin-access';
import { tracked } from '@/lib/server/audit-route';
import { decideReturn } from '@/lib/server/order-returns';
export const PUT = tracked(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const user = (await auth())?.user;
    if (!user?.id || !isAdmin(user.role))
      return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
    return decideReturn(
      (await params).id,
      user.id,
      await request.json().catch(() => null),
    );
  },
);
