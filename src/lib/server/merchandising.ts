import type { HomeRelease, Prisma } from '@prisma/client';
import { z } from 'zod';
import {
  fields,
  labels,
  translationsSchema,
  type Copy,
  type CopyKey,
} from '../i18n/campaign';
import { isLocale } from '../i18n/locale';
import { directory } from '../i18n/publication';
import type { Field } from '../i18n/coverage';
import { version } from './catalog-content';
import { reviewedRelease } from './release-copy';

type DB = Prisma.TransactionClient;
type Kind = keyof typeof fields;
const home = '/admin/home-config',
  settings = '/admin/settings';
export const merchandisingKind =
  /^(module|release|hero|banner|announcement|detail|brand)(:|$)/;
const moduleRow = z.object({
  id: z.string().min(1),
  enabled: z.literal(true),
  type: z.string(),
  config: z.record(z.string(), z.unknown()),
  translations: translationsSchema.optional(),
});
const bannerRow = z.object({
  id: z.string(),
  imageUrl: z.string(),
  linkUrl: z.string().nullable(),
  altText: z.string().nullable(),
  translations: translationsSchema,
});
// The rendering path and the worker must agree on exactly the same input. Order is not identity.
function describe(locale: string, source: string | undefined) {
  const result: Field[] = [];
  function add(
    resource: string,
    kind: Kind,
    raw: Record<string, unknown>,
    translations: unknown,
    editor: string,
    context: string,
    identity: unknown,
  ) {
    const parsed = translationsSchema.safeParse(translations ?? {}).data;
    const from: Copy | undefined = isLocale(source)
      ? parsed?.[source]
      : undefined;
    for (const field of fields[kind]) {
      if (field === 'imageUrl') continue;
      const value = from?.[field] || raw[field];
      if (typeof value !== 'string' || !value.trim()) continue;
      result.push({
        resource,
        field,
        original: value,
        sourceVersion: version([resource, kind, source, value, identity]),
        locale,
        sourceLocale: source,
        editor,
        required: true,
        text: '',
        published: false,
        context: `${context} · ${labels[field]}`,
      });
    }
  }
  function layout(raw: unknown, release?: HomeRelease) {
    const window = release
      ? [
          release.id,
          release.revision,
          release.scope,
          release.startsAt,
          release.endsAt,
        ]
      : null;
    const title = release
      ? `${release.scope} · ${release.id} v${release.revision}`
      : '默认首页';
    for (const row of Array.isArray(raw) ? raw : []) {
      const m = moduleRow.safeParse(row).data;
      if (
        !m ||
        !Object.hasOwn(fields, m.type) ||
        m.config.enabled === false ||
        m.config.confirmed === false
      )
        continue;
      add(
        release ? `release:${release.id}:${m.id}` : `module:${m.id}`,
        m.type as Kind,
        m.config,
        m.translations,
        home,
        `${title} · ${m.id}`,
        [window, m.config],
      );
    }
    if (release && Array.isArray(release.banners))
      for (const row of release.banners) {
        const b = bannerRow.safeParse(row).data;
        if (b)
          add(
            `hero:${release.id}:${b.id}`,
            'banner',
            b,
            b.translations,
            home,
            `${title} · 横幅 ${b.id}`,
            [window, b.imageUrl, b.linkUrl, b.altText],
          );
      }
  }
  return { result, add, layout };
}
async function load(db: DB, locale: string, entries: Field[]) {
  if (!entries.length) return entries;
  const copies = await db.catalogTranslation.findMany({
    where: {
      locale,
      published: true,
      resource: { in: [...new Set(entries.map(f => f.resource))] },
    },
  });
  const map = new Map(
    copies.map(c => [JSON.stringify([c.resource, c.field]), c]),
  );
  for (const f of entries) {
    const row = map.get(JSON.stringify([f.resource, f.field]));
    if (row) {
      f.text = row.text;
      f.published = true;
      f.translatedFrom = row.sourceVersion;
    }
  }
  return entries;
}
async function standalone(
  db: DB,
  d: ReturnType<typeof describe>,
  resources?: string[],
) {
  const ids = (prefix: string) =>
    resources
      ?.filter(r => r.startsWith(prefix + ':'))
      .map(r => r.slice(prefix.length + 1));
  const copies = new Map(
    (
      await db.campaignCopy.findMany({ where: { resource: { in: resources } } })
    ).map(r => [r.resource, r.translations]),
  );
  if (!resources || ids('banner')?.length)
    for (const b of await db.homeBanner.findMany({
      where: { isActive: true, id: { in: ids('banner') } },
    })) {
      const key = 'banner:' + b.id;
      d.add(
        key,
        'banner',
        { altText: b.altText },
        copies.get(key),
        home + '/banners',
        `横幅 ${b.id}`,
        [b.imageUrl, b.linkUrl, b.altText],
      );
    }
  if (!resources || ids('announcement')?.length)
    for (const a of await db.announcement.findMany({
      where: { isActive: true, id: { in: ids('announcement') } },
    })) {
      const key = 'announcement:' + a.id;
      d.add(
        key,
        'announcement',
        { title: a.title, content: a.content },
        copies.get(key),
        settings,
        `公告 ${a.title || a.id}`,
        [a.updatedAt, a.startsAt, a.endsAt],
      );
    }
  for (const k of ['detail', 'brand'] as const)
    if (!resources || resources.includes(k))
      d.add(
        k,
        k,
        {},
        copies.get(k),
        settings,
        k === 'detail' ? '商品详情' : '品牌',
        null,
      );
}
export async function merchFields(
  db: DB,
  locale: string,
  source?: string,
  roots?: string[],
) {
  const d = describe(locale, source);
  if (!roots || roots.includes('global')) {
    const active = await db.homeConfig.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
    d.layout(active?.modules);
    await standalone(db, d);
  }
  const releases = await db.homeRelease.findMany({
    where: {
      id: { in: roots },
      publishedAt: { not: null },
      withdrawnAt: null,
      endsAt: { gt: new Date() },
    },
  });
  for (const row of releases) {
    const snapshot = await reviewedRelease(db, row);
    d.layout(snapshot.modules, snapshot);
  }
  return load(db, locale, d.result);
}
export async function reviewedMerch(
  db: DB,
  locale: string,
  input:
    | { resources: string[] }
    | { modules: unknown; release?: HomeRelease; preview?: boolean },
) {
  const output = new Map<string, Copy>();
  if (isLocale(locale)) return output;
  const s = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true },
  });
  const lang = directory(s?.languageDirectory).editable.find(
    e => e.code === locale && e.state === 'published',
  );
  if (!lang) return output;
  const d = describe(locale, lang.source);
  if ('resources' in input) await standalone(db, d, input.resources);
  else d.layout(input.modules, input.release);
  const entries = await load(db, locale, d.result);
  const drafts =
    'preview' in input && input.preview
      ? await db.translationWork.findMany({
          where: {
            locale,
            resource: { in: entries.map(f => f.resource) },
            draft: { not: null },
            state: { not: 'rejected' },
          },
        })
      : [];
  for (const f of entries) {
    const candidate = drafts.find(
      t =>
        t.resource === f.resource &&
        t.field === f.field &&
        t.sourceVersion === f.sourceVersion &&
        t.liveVersion === version([f.text, f.published, f.translatedFrom]),
    );
    const text =
      candidate?.draft || (f.sourceVersion === f.translatedFrom ? f.text : '');
    if (!text) continue;
    const group = output.get(f.resource) ?? {};
    group[f.field as CopyKey] = text;
    output.set(f.resource, group);
  }
  return output;
}
