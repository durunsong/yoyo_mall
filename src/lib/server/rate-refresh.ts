import { audit } from '@/lib/server/admin-audit';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { validPolicy } from './currency';

// Adapters are supplied by the server, never by a client URL. Only the local
// disposable catalog environment has an interactive test adapter.
export function availableSource() {
  if (process.env.YOYO_CATALOG_TEST !== '1') return null;
  const db = new URL(process.env.DATABASE_URL!);
  return db.hostname === '127.0.0.1' && db.pathname === '/yoyo_catalog_test'
    ? 'fixture'
    : null;
}
type Source = {
  name: string;
  read: (base: string, target: string, signal: AbortSignal) => Promise<unknown>;
};
const observation = z
  .object({
    base: z.string(),
    target: z.string(),
    observedAt: z.string().datetime(),
    rate: z.string().regex(/^\d{1,12}(?:\.\d{1,12})?$/),
  })
  .strict();
async function read(source: Source, base: string, target: string) {
  const signal = AbortSignal.timeout(5000);
  try {
    const result = await Promise.race([
      source.read(base, target, signal),
      new Promise<never>((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), {
          once: true,
        }),
      ),
    ]);
    const parsed = observation.safeParse(result);
    if (
      !parsed.success ||
      parsed.data.base !== base ||
      parsed.data.target !== target
    )
      return { error: 'INVALID' } as const;
    return { sample: parsed.data } as const;
  } catch (error) {
    return {
      error:
        signal.aborted ||
        (error instanceof Error && error.name === 'TimeoutError')
          ? 'TIMEOUT'
          : 'SOURCE_FAILED',
    } as const;
  }
}
export async function refreshRate(
  pair: string,
  source: Source,
  force = false,
  expectedRevision?: number,
  operator?: string,
) {
  const config = await prisma.rateRefresh.findUnique({ where: { pair } });
  if (!config?.enabled || config.source !== source.name) return 'DISABLED';
  if (config.locked) return 'LOCKED';
  if (expectedRevision !== undefined && config.revision !== expectedRevision)
    return 'CONFLICT';
  if (
    !force &&
    config.checkedAt &&
    +config.checkedAt + config.intervalSeconds * 1000 > Date.now()
  )
    return 'NOT_DUE';
  const previous = await prisma.rateVersion.findFirst({
    where: { pair },
    orderBy: { revision: 'desc' },
  });
  if (!previous) return 'NO_POLICY';
  // No network I/O inside the transaction. Only the same configuration and
  // manual policy may consume this observation when the request finishes.
  const { base, target, adjustment, precision, rounding, ending, reversible } =
    previous;
  const result = await read(source, base, target);
  try {
    return await prisma.$transaction(
      async db => {
        const current = await db.rateVersion.findFirst({
          where: { pair },
          orderBy: { revision: 'desc' },
        });
        if (current?.id !== previous.id) return 'CONFLICT';
        const now = new Date();
        const claimed = await db.rateRefresh.updateMany({
          where: {
            pair,
            revision: config.revision,
            enabled: true,
            locked: false,
            source: source.name,
          },
          data: { revision: { increment: 1 }, checkedAt: now },
        });
        if (!claimed.count) return 'CONFLICT';
        const failed = async (failure: string) => {
          if (operator)
            await audit(
              db,
              operator,
              'refresh.run',
              pair,
              config.revision + 1,
              'FAILED',
              failure,
            );
          await db.rateRefresh.update({ where: { pair }, data: { failure } });
          return failure;
        };
        if (result.error) return failed(result.error);
        const startsAt = new Date(result.sample.observedAt);
        const endsAt = new Date(+startsAt + config.lifetimeSeconds * 1000);
        if (startsAt > now || !Number.isFinite(+startsAt))
          return failed('INVALID');
        // Source is fixed per pair. Keep the high-water mark across locks,
        // manual replacements and disables; replay must not renew a window.
        if (+startsAt === config.observedAt?.getTime()) {
          if (operator)
            await audit(
              db,
              operator,
              'refresh.duplicate',
              pair,
              config.revision + 1,
            );
          return 'DUPLICATE';
        }
        if (
          startsAt <= current.startsAt ||
          (config.observedAt && startsAt < config.observedAt) ||
          endsAt <= now
        )
          return failed('STALE');
        const next = {
          pair,
          base,
          target,
          adjustment,
          precision,
          rounding,
          ending,
          reversible,
          rate: new Prisma.Decimal(result.sample.rate),
          source: source.name,
          startsAt,
          endsAt,
          revision: current.revision + 1,
          operator: `auto:${source.name}`,
        };
        if (!validPolicy(next)) return failed('INVALID');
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
          return failed('DIRECTION_CONFLICT');
        const version = await db.rateVersion.create({ data: next });
        if (operator)
          await audit(db, operator, 'refresh.run', pair, version.id);
        await db.rateRefresh.update({
          where: { pair },
          data: { successAt: now, observedAt: startsAt, failure: null },
        });
        return 'PUBLISHED';
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2034'].includes(e.code)
    )
      return 'CONFLICT';
    throw e;
  }
}

// Scheduler entry point. The caller supplies an approved adapter, not a production schedule.
export async function runDueRates(source: Source) {
  const rows = await prisma.rateRefresh.findMany({
    where: { enabled: true, locked: false, source: source.name },
    select: { pair: true },
  });
  const results = [];
  for (const { pair } of rows)
    results.push({ pair, result: await refreshRate(pair, source) });
  return results;
}
