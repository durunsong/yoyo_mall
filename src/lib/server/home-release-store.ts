import { reviewedRelease } from '@/lib/server/release-copy';
import { audit } from '@/lib/server/admin-audit';
import 'server-only';
import { Prisma, type HomeRelease } from '@prisma/client';
import { z } from 'zod';
import { stat } from 'node:fs/promises';
import { prisma } from '@/lib/prisma';
import { prepareModules } from '@/lib/admin/campaign-modules';
import { safeHomeUrl, translationsSchema, copyFor } from '@/lib/i18n/campaign';
import type { Locale } from '@/lib/i18n/locale';
import { chooseHomeRelease, releaseWindow } from './home-releases';
import { eligibleCurrency, marketOptions } from './sales-market';
import { homePlan } from './storefront-home';

export class ReleaseError extends Error {
  constructor(
    message: string,
    readonly status = 409,
  ) {
    super(message);
  }
}
export async function liveRelease(country: string, now = new Date()) {
  try {
    const rows = await prisma.homeRelease.findMany({
      where: {
        scope: { in: ['store', country] },
        publishedAt: { lte: now },
        withdrawnAt: null,
        startsAt: { lte: now },
        endsAt: { gt: now },
      },
    });
    const release = chooseHomeRelease(rows, country, now);
    return release ? await reviewedRelease(prisma, release) : undefined;
  } catch (error) {
    // Rolling deployment: the legacy store is still authoritative before migration.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2021'
    )
      return;
    throw error;
  }
}

type Db = Prisma.TransactionClient;
async function snapshot(db: Db) {
  const banners = await db.homeBanner.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      imageUrl: true,
      linkUrl: true,
      altText: true,
      sortOrder: true,
    },
  });
  const copies = await db.campaignCopy.findMany({
    where: { resource: { in: banners.map(b => 'banner:' + b.id) } },
  });
  const translations = new Map(
    copies.map(row => [row.resource, row.translations]),
  );
  return banners.map(b => ({
    ...b,
    translations: translationsSchema.parse(
      translations.get('banner:' + b.id) ?? {},
    ),
  }));
}
type Banners = Awaited<ReturnType<typeof snapshot>>;
export function frozenBanners(
  release: Pick<HomeRelease, 'banners'>,
  locale: Locale,
  fallback: Locale,
) {
  return (release.banners as Banners).map(({ translations, ...b }) => {
    const copy = copyFor(translations, locale, fallback);
    return {
      ...b,
      linkUrl: safeHomeUrl(b.linkUrl) ?? null,
      imageUrl: copy.imageUrl || b.imageUrl,
      altText: copy.altText || b.altText,
      buttonText: copy.buttonText,
    };
  });
}

async function checkAssets(row: HomeRelease) {
  const banners = row.banners as Banners;
  const images = new Set<string>();
  const missing = new ReleaseError('图片素材已失效，请核对后重新保存草稿', 422);
  if (homePlan(row.modules).banner) {
    for (const b of banners) {
      images.add(b.imageUrl);
      for (const copy of Object.values(b.translations))
        if (copy.imageUrl) images.add(copy.imageUrl);
    }
  }
  for (const locale of ['en-US', 'zh-CN'] as const) {
    for (const block of homePlan(row.modules, locale).blocks) {
      if ('imageUrl' in block.config && block.config.imageUrl)
        images.add(block.config.imageUrl);
    }
  }
  for (const image of images) {
    if (!safeHomeUrl(image)) throw missing;
    // Never probe arbitrary network URLs from the application server.
    if (image.startsWith('/')) {
      const path = image.split(/[?#]/)[0];
      if (
        !/^\/[\w./-]+\.(?:png|webp|jpeg|jpg|gif|avif|svg)$/i.test(path) ||
        path.includes('..') ||
        !(await stat('public' + path).catch(() => null))?.isFile()
      )
        throw missing;
    } else {
      const { getFileUrl, fileExists } = await import('@/lib/oss');
      const key = new URL(image).pathname.slice(1);
      if (!key || getFileUrl(key) !== image || !(await fileExists(key)))
        throw missing;
    }
  }
}
const command = z.object({
  action: z.enum(['save', 'restore', 'publish', 'withdraw']),
  id: z.string().min(1).optional(),
  revision: z.number().int().positive().optional(),
  scope: z
    .string()
    .regex(/^(store|[A-Z]{2})$/)
    .optional(),
  modules: z.unknown().optional(),
});
async function requireMarket(db: Db, scope: string) {
  if (scope === 'store') return;
  const m = await db.marketConfig.findUnique({
    where: { countryCode: scope },
    include: { shippingZones: true },
  });
  if (!m || !eligibleCurrency(m, marketOptions(m).preferred))
    throw new ReleaseError('目标市场不可用', 422);
}
const conflict = () => new ReleaseError('版本已过期或时段冲突，请刷新后重试');
export async function changeRelease(input: unknown, actor: string) {
  const { action, id, revision, modules, scope } = command.parse(input);
  // Check external assets without holding a DB connection. Recheck revision and references inside the transaction.
  if (action === 'publish' && id) {
    const draft = await prisma.homeRelease.findUnique({ where: { id } });
    if (!draft || draft.revision !== revision) throw conflict();
    if (!draft.publishedAt) await checkAssets(draft);
  }
  return prisma
    .$transaction(
      async db => {
        async function saved<T extends { id: string; revision: number }>(
          write: Promise<T>,
        ) {
          const updated = await write;
          await audit(
            db,
            actor,
            `home-release.${action}`,
            updated.id,
            updated.revision,
          );
          return updated;
        }
        const row = id
          ? await db.homeRelease.findUnique({ where: { id } })
          : null;
        if (id && (!row || row.revision !== revision)) throw conflict();
        if (action === 'save' || action === 'restore') {
          const window = releaseWindow.parse(input);
          if (action === 'restore') {
            if (!row?.publishedAt) throw conflict();
            await requireMarket(db, row.scope);
            return saved(
              db.homeRelease.create({
                data: {
                  ...window,
                  scope: row.scope,
                  modules: row.modules as Prisma.InputJsonArray,
                  banners: row.banners as Prisma.InputJsonArray,
                  restoredFrom: row.id,
                  editedBy: actor,
                },
              }),
            );
          }
          if (!scope || row?.publishedAt) throw conflict();
          await requireMarket(db, scope);
          const validated = prepareModules(modules);
          if (!validated) throw new ReleaseError('请检查模块、图片和链接', 400);
          const data = {
            ...window,
            scope,
            modules: validated as unknown as Prisma.InputJsonArray,
            banners: await snapshot(db),
            editedBy: actor,
          };
          if (!row) return saved(db.homeRelease.create({ data }));
          return saved(
            db.homeRelease.update({
              where: { id: row.id, revision, publishedAt: null },
              data: { ...data, revision: { increment: 1 } },
            }),
          );
        }
        if (!row) throw conflict();
        const now = new Date();
        if (action === 'withdraw') {
          if (!row.publishedAt) throw conflict();
          if (row.withdrawnAt) return row;
          return saved(
            db.homeRelease.update({
              where: { id: row.id, revision, withdrawnAt: null },
              data: { withdrawnBy: actor, withdrawnAt: now },
            }),
          );
        }
        if (row.withdrawnAt) throw conflict();
        if (row.publishedAt) return row;
        if (row.endsAt <= now) throw new ReleaseError('结束时间已过');
        await requireMarket(db, row.scope);
        if (homePlan(row.modules).banner) {
          const banners = row.banners as Banners;
          const count = await db.homeBanner.count({
            where: { id: { in: banners.map(b => b.id) } },
          });
          if (count !== banners.length)
            throw new ReleaseError('轮播素材已删除，请重新保存草稿', 422);
        }
        const overlap = await db.homeRelease.findFirst({
          where: {
            scope: row.scope,
            publishedAt: { not: null },
            withdrawnAt: null,
            startsAt: { lt: row.endsAt },
            endsAt: { gt: row.startsAt },
          },
        });
        if (overlap) throw conflict();
        return saved(
          db.homeRelease.update({
            where: { id: row.id, revision, publishedAt: null },
            data: { publishedBy: actor, publishedAt: now },
          }),
        );
      },
      { isolationLevel: 'Serializable' },
    )
    .catch(error => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2025'].includes(error.code)
      )
        throw conflict();
      throw error;
    });
}
