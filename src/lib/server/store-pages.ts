import { rawQueryCode } from './raw-query-error';
import { publicRead } from '@/lib/server/public-cache';
import { audit } from '@/lib/server/admin-audit';
import 'server-only';
import { isLocale } from '../i18n/locale';
import { serviceLanguages, translatedPages } from './service-copy';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  pageInput,
  pageLinks,
  type PageInput,
} from '@/lib/navigation/store-pages';
import { shoppingPreferences } from './shopping-preferences';
import { storefrontLocale } from './storefront-locale';
import { eligibleCurrency, marketOptions } from './sales-market';

const key = z.object({
  id: z.string().min(1),
  revision: z.number().int().positive(),
  published: z.number().int().positive().nullable(),
});
const change = z.union([
  key.extend({ action: z.enum(['publish', 'withdraw']) }).strict(),
  key.extend({ action: z.literal('save'), data: pageInput }).strict(),
  z.object({ action: z.literal('save'), data: pageInput }).strict(),
]);
export async function writePage(raw: unknown, author: string) {
  const cmd = change.parse(raw);
  return prisma.$transaction(
    async db => {
      async function saved<T extends { id: string; revision: number }>(
        write: Promise<T>,
      ) {
        const updated = await write;
        await audit(
          db,
          author,
          `page.${cmd.action}`,
          updated.id,
          updated.revision,
        );
        return updated;
      }
      const ref =
        'id' in cmd
          ? { id: cmd.id, revision: cmd.revision, published: cmd.published }
          : null;
      const current = ref
        ? await db.storePage.findUniqueOrThrow({ where: ref })
        : null;
      const country =
        current?.scope ?? ('data' in cmd ? cmd.data.scope : 'store');
      if (country !== 'store' && cmd.action !== 'withdraw') {
        const market = await db.marketConfig.findUnique({
          where: { countryCode: country },
          include: { shippingZones: true },
        });
        if (
          !market ||
          !eligibleCurrency(market, marketOptions(market).preferred)
        )
          throw new Error('MARKET');
      }
      if (cmd.action === 'save') {
        const { slug, locale, scope, ...content } = cmd.data;
        const versions = {
          create: { ...content, author, version: (current?.revision ?? 0) + 1 },
        };
        if (!ref)
          return saved(
            db.storePage.create({
              data: { slug, locale, scope, versions },
            }),
          );
        return saved(
          db.storePage.update({
            where: { ...ref, slug, locale, scope },
            data: { revision: { increment: 1 }, versions },
          }),
        );
      }
      // Publish only a stored version, never a caller-supplied body or navigation target.
      return saved(
        db.storePage.update({
          where: {
            id: cmd.id,
            revision: cmd.revision,
            published: cmd.published,
          },
          data: { published: cmd.action === 'publish' ? cmd.revision : null },
        }),
      );
    },
    { isolationLevel: 'Serializable' },
  );
}
export const readPages = publicRead(
  'published-pages',
  ['services', 'settings', 'translations'],
  async (country: string, locale: string, slug?: string) => {
    try {
      const target = isLocale(locale)
        ? undefined
        : (await serviceLanguages(prisma)).find(
            e => e.code === locale && e.state === 'published',
          );
      if (!isLocale(locale) && !isLocale(target?.source)) return [];
      const source = target?.source ?? locale;
      const rows = await prisma.$queryRaw<
        (Omit<PageInput, 'locale'> & {
          id: string;
          locale: string;
          published: number;
        })[]
      >`
     SELECT DISTINCT ON (p.slug) p.id,p.published,p.slug,p.scope,p.locale,v.title,v.body,v.image,v.alt,v.header,v.footer,v."order"
     FROM store_pages p JOIN store_page_versions v ON v."pageId"=p.id AND v.version=p.published
     WHERE p.scope IN ('store',${country}) AND p.locale=${source} ${slug ? Prisma.sql`AND p.slug=${slug}` : Prisma.empty}
     ORDER BY p.slug, (p.scope=${country}) DESC`;
      return target ? await translatedPages(prisma, target, rows) : rows;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        rawQueryCode(e) === '42P01'
      )
        return [];
      throw e;
    }
  },
);
export async function publicPages(slug?: string, requested?: string) {
  const [{ confirmed, country }, fallback] = await Promise.all([
    shoppingPreferences(),
    storefrontLocale(),
  ]);
  // The footer validates the requested locale against the published directory.
  const locale = requested ?? fallback;
  const scope = confirmed ? country : 'store';
  const rows = await readPages(scope, locale, slug);
  return { rows, links: pageLinks(rows, scope, locale) };
}

// Reject the entire batch before calling storage. Include historical versions and frozen orders.
export async function mediaInUse(keys: string[]) {
  const [result] = await prisma.$queryRaw<{ used: boolean }[]>`
 SELECT EXISTS (
   SELECT 1 FROM (
     SELECT image AS ref FROM store_page_versions UNION ALL SELECT url FROM product_images
     UNION ALL SELECT image FROM categories UNION ALL SELECT "imageUrl" FROM announcements
     UNION ALL SELECT "imageUrl" FROM home_banners UNION ALL SELECT avatar FROM users
     UNION ALL SELECT unnest(images) FROM reviews UNION ALL SELECT modules::text FROM home_configs
     UNION ALL SELECT translations::text FROM campaign_copy UNION ALL SELECT banners::text FROM home_releases
     UNION ALL SELECT modules::text FROM home_releases UNION ALL SELECT "productSnapshot"::text FROM order_items
   ) refs WHERE EXISTS (SELECT 1 FROM unnest(${keys}::text[]) AS k WHERE strpos(ref, k)>0)
 ) AS used`;
  return result.used;
}
