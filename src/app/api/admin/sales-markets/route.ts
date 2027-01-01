import { key, currency, options, changes } from '@/lib/server/market-draft';
import { activation } from '@/lib/server/market-activation';
import { invalidateShipping } from '@/lib/server/store-service';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { directory } from '@/lib/i18n/publication';
import { prisma } from '@/lib/prisma';
import {
  eligibleCurrency,
  marketOptions,
  type Market,
} from '@/lib/server/sales-market';

const version = { id: key, revision: z.number().int().nonnegative() };
const edit = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('create'),
      countryCode: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2}$/),
      countryName: key,
      copyFrom: key.optional(),
      currency,
    })
    .strict(),
  z.object({ action: z.literal('draft'), ...version, options }).strict(),
  z.object({ action: z.literal('preview'), ...version }).strict(),
  z
    .object({
      action: z.literal('publish'),
      ...version,
      digest: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .optional(),
    })
    .strict(),
  z.object({ action: z.literal('disable'), ...version }).strict(),
  z
    .object({
      action: z.literal('zone'),
      ...version,
      zoneId: key,
      enabled: z.boolean(),
    })
    .strict(),
]);

function fail(error: string, status = 400): never {
  throw Object.assign(new Error(error), { status });
}
function failure(e: unknown) {
  if (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2002', 'P2025', 'P2034'].includes(e.code)
  ) {
    return Response.json({ error: 'CONFLICT' }, { status: 409 });
  }
  if (e instanceof Error && 'status' in e && typeof e.status === 'number') {
    return Response.json({ error: e.message }, { status: e.status });
  }
  return Response.json({ error: 'UNAVAILABLE' }, { status: 503 });
}
async function languages(db: Prisma.TransactionClient): Promise<string[]> {
  const settings = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true },
  });
  return directory(settings?.languageDirectory).available;
}
function ready(m: Market, o: z.infer<typeof options>, available: string[]) {
  const proposed = { ...m, ...changes(o) };
  return (
    o.languages.every(l => available.includes(l)) &&
    o.currencies.every(c => eligibleCurrency(proposed, c))
  );
}
export async function GET() {
  try {
    await requireAdmin();
    const available = await languages(prisma);
    const rows = await prisma.marketConfig.findMany({
      include: { shippingZones: { orderBy: { code: 'asc' } } },
      orderBy: { countryCode: 'asc' },
    });
    const markets = rows.map(m => {
      const live = marketOptions(m);
      const parsed = options.safeParse(m.salesDraft);
      return {
        id: m.id,
        countryCode: m.countryCode,
        countryName: m.countryName,
        currency: m.currency,
        salesEnabled: m.salesEnabled,
        salesRevision: m.salesRevision,
        live,
        active: eligibleCurrency(m, live.preferred),
        draft: parsed.success ? parsed.data : null,
        ready: parsed.success && ready(m, parsed.data, available),
        zones: m.shippingZones.map(({ id, name, enabled }) => ({
          id,
          name,
          enabled,
        })),
      };
    });
    return Response.json({ markets, languages: available });
  } catch (e) {
    return failure(e);
  }
}

async function handlePUT(request: Request) {
  try {
    const { user } = await requireAdmin();
    const parsed = edit.safeParse(await request.json().catch(() => null));
    if (!parsed.success) fail('INVALID_OPTIONS');
    const input = parsed.data;
    const preview = await prisma.$transaction(
      async db => {
        const record = async (
          marketId: string,
          details: Prisma.InputJsonObject,
        ) => {
          const change = await db.marketChange.create({
            data: {
              operator: user.id,
              marketId,
              action: input.action,
              details,
            },
          });
          await audit(
            db,
            user.id,
            `market.${input.action}`,
            marketId,
            change.id,
          );
        };
        if (input.action === 'create') {
          const { countryCode, countryName, currency } = input;
          if (
            await db.marketConfig.count({
              where: {
                countryCode: { equals: countryCode, mode: 'insensitive' },
              },
            })
          )
            fail('DUPLICATE_COUNTRY');
          const source = input.copyFrom
            ? await db.marketConfig.findUnique({
                where: { id: input.copyFrom },
              })
            : null;
          if (input.copyFrom && !source) fail('CONFLICT', 409);
          // Whitelist only the language choices and supported currency preferences.
          // Destination rules, financial terms, approvals and delivery are independent.
          const original = source ? marketOptions(source) : null;
          const copied = original
            ? options.safeParse({
                languages: original.languages,
                currencies: original.currencies,
                preferred: original.preferred,
                restrictedProducts: [],
                restrictedCategories: [],
              })
            : null;
          if (copied && !copied.success) fail('INVALID_OPTIONS');
          const market = await db.marketConfig.create({
            data: {
              countryCode,
              countryName,
              currency,
              salesEnabled: false,
              languages: await languages(db),
              salesDraft: copied?.data,
            },
          });
          await record(market.id, input);
          return;
        }
        const market = await db.marketConfig.findUnique({
          where: { id: input.id },
          include: { shippingZones: true },
        });
        if (
          market?.salesEnabled &&
          input.action === 'publish' &&
          input.digest &&
          market.salesRevision === input.revision + 1
        ) {
          const replay = await db.marketChange.findFirst({
            where: {
              marketId: market.id,
              operator: user.id,
              action: 'publish',
              AND: [
                { details: { path: ['digest'], equals: input.digest } },
                { details: { path: ['revision'], equals: input.revision } },
              ],
            },
          });
          if (replay) return;
        }
        if (!market || market.salesRevision !== input.revision)
          fail('CONFLICT', 409);
        const data: Prisma.MarketConfigUpdateInput = {
          salesRevision: { increment: 1 },
        };
        if (input.action === 'draft') {
          data.salesDraft = input.options;
          // An unpublished edit must not invalidate a customer's live quote.
          data.updatedAt = market.updatedAt;
        } else if (input.action === 'disable') data.salesEnabled = false;
        else if (input.action === 'zone') {
          if (!market.shippingZones.some(z => z.id === input.zoneId))
            fail('INVALID_ZONE');
          await db.shippingZone.update({
            where: { id: input.zoneId, marketId: market.id },
            data: { enabled: input.enabled, laneRevision: { increment: 1 } },
          });
          await invalidateShipping(db);
        } else {
          const saved = options.safeParse(market.salesDraft);
          if (!saved.success) fail('NOT_READY');
          if (input.action === 'publish' && !input.digest)
            fail('PREVIEW_REQUIRED');
          const report = await activation(
            db,
            {
              ...market,
              ...changes(saved.data),
            },
            market.restrictedCategories,
          );
          if (input.action === 'preview') return report;
          if (input.digest !== report.digest) fail('CONFLICT', 409);
          if (!report.ready || !ready(market, saved.data, await languages(db)))
            fail('NOT_READY');
          Object.assign(data, changes(saved.data), {
            regionalRules: saved.data.region ?? Prisma.DbNull,
            salesDraft: Prisma.DbNull,
          });
        }
        const updated = await db.marketConfig.update({
          where: { id: market.id, salesRevision: input.revision },
          data,
        });
        await record(market.id, {
          ...input,
          live: marketOptions(updated),
          enabled: updated.salesEnabled,
        });
      },
      { isolationLevel: 'Serializable', timeout: 20000 },
    );
    return Response.json(preview ?? { success: true }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (e) {
    return failure(e);
  }
}
export const PUT = tracked(handlePUT, 'services');
