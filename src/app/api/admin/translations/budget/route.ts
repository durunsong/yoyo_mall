import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/authz';
import { audit, currentRole } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { totals, ceiling } from '@/lib/server/translation-budget';
const units = z.number().int().min(0).max(2000000000);
const schema = z
  .object({
    daily: units,
    monthly: units,
    concurrency: z.number().int().min(1).max(4),
    revision: units,
  })
  .strict();
async function handle(req: Request) {
  try {
    const { user } = await requireAdmin();
    const canManage = (await currentRole(user.id, user.role)) === 'SUPER_ADMIN';
    const id = 'global';
    if (req.method === 'POST') {
      if (!canManage)
        return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
      const { revision, ...limits } = schema.parse(await req.json());
      await prisma.$transaction(async db => {
        await db.$executeRaw`SELECT pg_advisory_xact_lock(134,144)`;
        const updated = revision
          ? await db.translationBudget.update({
              where: { id, revision },
              data: { ...limits, revision: { increment: 1 } },
            })
          : await db.translationBudget.create({ data: { id, ...limits } });
        if (
          (await audit(
            db,
            user.id,
            'translation.budget',
            `${limits.daily}:${limits.monthly}:${limits.concurrency}`,
            updated.revision,
          )) !== 'SUPER_ADMIN'
        )
          throw Object.assign(Error(), { status: 403 });
      });
    }
    const budget = await prisma.translationBudget.findUnique({ where: { id } });
    const pending = await prisma.translationUsage.findMany({
      where: { state: { in: ['sent', 'unknown', 'overrun'] } },
      select: {
        batch: true,
        key: true,
        period: true,
        locale: true,
        lane: true,
        reserved: true,
        state: true,
        actual: true,
      },
      take: 50,
      orderBy: { period: 'desc' },
    });
    return Response.json(
      {
        canManage,
        budget,
        maximum: ceiling(),
        used: await totals(prisma, new Date()),
        pending: canManage ? pending : [],
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    const status =
      e instanceof z.ZodError || e instanceof SyntaxError
        ? 400
        : e instanceof Error && 'status' in e && typeof e.status === 'number'
          ? e.status
          : e instanceof Error &&
              'code' in e &&
              ['P2025', 'P2002'].includes(String(e.code))
            ? 409
            : 503;
    return Response.json({ error: 'UNAVAILABLE' }, { status });
  }
}
export const GET = handle;
export const POST = tracked(handle);
