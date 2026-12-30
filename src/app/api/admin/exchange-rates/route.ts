import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { availableSource, refreshRate } from '@/lib/server/rate-refresh';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { SUPPORTED_CURRENCIES } from '@/lib/payments/stripe-transition';
import { prisma } from '@/lib/prisma';
import {
  convertCurrencyAmount,
  ratePair,
  validPolicy,
} from '@/lib/server/currency';

const code = z.string().refine(c => Object.hasOwn(SUPPORTED_CURRENCIES, c));
const quote = z
  .object({ base: code, target: code, amount: z.string().max(12) })
  .strict();
const windowFields = {
  base: code,
  target: code,
  revision: z.number().int().min(0).max(2147483646),
  startsAt: z
    .string()
    .datetime()
    .transform(s => new Date(s)),
  endsAt: z
    .string()
    .datetime()
    .transform(s => new Date(s)),
};
const edit = z.union([
  z
    .object({ ...windowFields, restoredFrom: z.string().min(1).max(100) })
    .strict(),
  z
    .object({
      ...windowFields,
      source: z.string().trim().min(1).max(150),
      rate: z
        .string()
        .regex(/^\d{1,12}(?:\.\d{1,12})?$/)
        .transform(s => new Prisma.Decimal(s)),
      adjustment: z
        .string()
        .regex(/^-?\d{1,5}(?:\.\d{1,4})?$/)
        .transform(s => new Prisma.Decimal(s)),
      precision: z.number().int(),
      ending: z.string().nullable(),
      rounding: z.enum(['HALF_UP', 'DOWN', 'UP']),
      reversible: z.boolean(),
    })
    .strict(),
]);
const error = (error: string, status = 400) =>
  Response.json({ error }, { status });
function failure(e: unknown) {
  if (e instanceof Error && 'status' in e && typeof e.status === 'number')
    return error(e.message, e.status);
  if (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2002', 'P2034'].includes(e.code)
  )
    return error('CONFLICT', 409);
  return error('UNAVAILABLE', 503);
}
export async function GET() {
  try {
    await requireAdmin();
    const versions = await prisma.rateVersion.findMany({
      orderBy: [{ pair: 'asc' }, { revision: 'desc' }],
    });
    const refresh = await prisma.rateRefresh.findMany();
    return Response.json({
      versions,
      refresh,
      availableSource: availableSource(),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    await requireAdmin();
    const input = quote.safeParse(await request.json().catch(() => null));
    if (!input.success) return error('INVALID_INPUT');
    const { amount, base, target } = input.data;
    const result = await convertCurrencyAmount(amount, base, target);
    return Response.json(result, { status: 'error' in result ? 422 : 200 });
  } catch (e) {
    return failure(e);
  }
}
async function handlePUT(request: Request) {
  try {
    const { user } = await requireAdmin();
    const parsed = edit.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return error('INVALID_INPUT');
    const input = parsed.data;
    const { base, target, revision, startsAt, endsAt } = input;
    if (base === target || !(startsAt < endsAt)) return error('INVALID_INPUT');
    const pair = ratePair(base, target);
    return await prisma.$transaction(
      async db => {
        const restoredFrom =
          'restoredFrom' in input ? input.restoredFrom : null;
        const terms =
          'restoredFrom' in input
            ? await db.rateVersion.findFirst({
                where: {
                  id: input.restoredFrom,
                  pair,
                  base,
                  target,
                  revision: { lte: revision },
                },
              })
            : input;
        if (!terms || !validPolicy(terms)) return error('INVALID_POLICY');
        const {
          rate,
          source,
          adjustment,
          precision,
          ending,
          rounding,
          reversible,
        } = terms;
        const next = {
          pair,
          revision: revision + 1,
          base,
          target,
          startsAt,
          endsAt,
          rate,
          source,
          adjustment,
          precision,
          ending,
          rounding,
          reversible,
          restoredFrom,
          operator: user.id,
        };
        const previous = await db.rateVersion.findFirst({
          where: { pair },
          orderBy: { revision: 'desc' },
        });
        if ((previous?.revision ?? 0) !== revision) {
          // The same operator retrying the exact same edit after a lost response
          // gets the original version. A different edit must explicitly rebase.
          const replay = await db.rateVersion.findFirst({ where: next });
          return replay
            ? Response.json({ version: replay })
            : error('CONFLICT', 409);
        }
        if (endsAt <= new Date()) return error('EXPIRED');
        if (
          await db.rateVersion.findFirst({
            where: {
              pair,
              base: target,
              startsAt: { lt: endsAt },
              endsAt: { gt: startsAt },
            },
          })
        )
          return error('DIRECTION_CONFLICT');
        const version = await db.rateVersion.create({ data: next });
        await audit(db, user.id, 'exchange-rates', pair, version.id);
        await db.rateRefresh.updateMany({
          where: { pair },
          data: { locked: true, operator: user.id, revision: { increment: 1 } },
        });
        return Response.json({ version });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    return failure(e);
  }
}

const pairFields = {
  base: code,
  target: code,
  revision: z.number().int().nonnegative(),
};
const refreshEdit = z.discriminatedUnion('action', [
  z
    .object({
      ...pairFields,
      action: z.literal('enable'),
      policyRevision: z.number().int().positive(),
      intervalSeconds: z.number().int().min(1).max(86400),
      lifetimeSeconds: z.number().int().min(1).max(604800),
    })
    .strict(),
  z.object({ ...pairFields, action: z.literal('disable') }).strict(),
  z.object({ ...pairFields, action: z.literal('lock') }).strict(),
  z.object({ ...pairFields, action: z.literal('resume') }).strict(),
  z
    .object({
      ...pairFields,
      action: z.literal('run'),
      rate: z.string().max(40),
      observedAt: z.string().max(50),
      timeout: z.boolean(),
    })
    .strict(),
]);
async function handlePATCH(request: Request) {
  try {
    const { user } = await requireAdmin();
    const parsed = refreshEdit.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return error('INVALID_INPUT');
    const input = parsed.data;
    const { base, target, revision, action } = input;
    const pair = ratePair(base, target);
    const source = availableSource();
    if (action === 'run') {
      if (source !== 'fixture') return error('NO_SOURCE', 403);
      const result = await refreshRate(
        pair,
        {
          name: source,
          read: async () => {
            if (input.timeout)
              throw new DOMException('Timeout', 'TimeoutError');
            return {
              base,
              target,
              rate: input.rate,
              observedAt: input.observedAt,
            };
          },
        },
        true,
        revision,
        user.id,
      );
      return Response.json(
        { result },
        { status: result === 'CONFLICT' ? 409 : 200 },
      );
    }
    return await prisma.$transaction(
      async db => {
        const current = await db.rateRefresh.findUnique({ where: { pair } });
        if ((current?.revision ?? 0) !== revision)
          return error('CONFLICT', 409);
        if (action === 'enable') {
          if (!source || (current && current.source !== source))
            return error('NO_SOURCE', 403);
          const policy = await db.rateVersion.findFirst({
            where: { pair },
            orderBy: { revision: 'desc' },
          });
          if (
            !policy ||
            policy.base !== base ||
            policy.revision !== input.policyRevision
          )
            return error('CONFLICT', 409);
          if (input.lifetimeSeconds < input.intervalSeconds)
            return error('INVALID_INPUT');
          const data = {
            source,
            operator: user.id,
            enabled: true,
            intervalSeconds: input.intervalSeconds,
            lifetimeSeconds: input.lifetimeSeconds,
          };
          await db.rateRefresh.upsert({
            where: { pair },
            create: { ...data, pair },
            update: { ...data, revision: { increment: 1 } },
          });
        } else {
          if (!current) return error('CONFLICT', 409);
          if (
            action === 'resume' &&
            (!current.enabled || current.source !== source)
          )
            return error('NO_SOURCE', 403);
          await db.rateRefresh.update({
            where: { pair },
            data: {
              operator: user.id,
              revision: { increment: 1 },
              ...(action === 'disable'
                ? { enabled: false }
                : { locked: action === 'lock' }),
            },
          });
        }
        await audit(db, user.id, `refresh.${action}`, pair, revision + 1);
        return Response.json({ result: 'SAVED' });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    return failure(e);
  }
}
export const PUT = tracked(handlePUT);
export const PATCH = tracked(handlePATCH);
