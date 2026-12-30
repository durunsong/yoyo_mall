import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { audit } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { reportingOptions } from '@/lib/server/reporting-currency';
const schema = reportingOptions
  .extend({
    base: z
      .string()
      .refine(s => Intl.supportedValuesOf('currency').includes(s)),
    day: z.string().date(),
    rate: z
      .string()
      .regex(/^\d{1,12}(\.\d{1,12})?$/)
      .refine(s => Number(s) > 0),
    source: z.string().trim().min(1).max(180),
    approved: z.literal(true),
  })
  .strict()
  .refine(s => s.base !== s.target);
export const POST = tracked(async (request: Request) => {
  try {
    const { user } = await requireAdmin();
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return Response.json(
        { error: '请核对日期、时区、直接汇率与审批依据' },
        { status: 400 },
      );
    const { approved, ...data } = parsed.data;
    const saved = await prisma.$transaction(async tx => {
      const rate = await tx.reportingRate.create({
        data: { ...data, operator: user.id },
      });
      await audit(tx, user.id, 'reporting.rate', rate.id, rate.day);
      return rate.id;
    });
    return Response.json({ id: saved, approved });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return Response.json(
        { error: '该日口径已冻结，不能覆盖' },
        { status: 409 },
      );
    if (e instanceof Error && 'status' in e && typeof e.status === 'number')
      return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
});
