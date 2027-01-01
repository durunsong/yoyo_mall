import {
  catalogPage,
  describeFields,
  loadCatalogCopy,
  productCopy,
  categoryCopy,
  liveProducts,
  type Scan,
} from './catalog-inventory';
import { Prisma } from '@prisma/client';
import { promotion } from '../promotion';
import { reviewedRelease } from '@/lib/server/release-copy';
import { merchFields, merchandisingKind } from './merchandising';
import { noticeFields } from './notice-copy';
import { marketingFields } from './offer-copy';
import { serviceFields, serviceKind } from './service-copy';
import { promptFields } from './prompt-copy';
import { z } from 'zod';
import { coverage, type Field } from '../i18n/coverage';
import { directory } from '../i18n/publication';
import { isLocale, type Locale } from '../i18n/locale';
import { fields, translationsSchema } from '../i18n/campaign';
import { editableTopics } from '../navigation/support';
import { collectFields, version } from './catalog-content';

const moduleSchema = z.object({
  id: z.string().min(1),
  enabled: z.literal(true),
  type: z.string(),
  config: z.record(z.string(), z.unknown()),
  translations: translationsSchema.optional(),
});
const productEditor = '/admin/products';
const footer = '/admin/footer-config';
const settings = '/admin/settings';
const home = '/admin/home-config';
const str = (s: unknown) => (typeof s === 'string' ? s : '');
const identity = (resource: string, field: string) =>
  JSON.stringify([resource, field]);

// Enumerate known copy only. Never walk arbitrary JSON, customer records or notification history.
export async function inventory(
  db: Prisma.TransactionClient,
  locale: Locale,
  query?: Scan,
) {
  const now = new Date();
  const store = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: {
      siteName: true,
      siteDescription: true,
      languageDirectory: true,
      defaultLanguage: true,
    },
  });
  const language = directory(
    store?.languageDirectory,
    store?.defaultLanguage,
  ).editable.find(e => e.code === locale);
  if (!language) throw Object.assign(new Error('LANGUAGE'), { status: 400 });
  if (query?.kind === 'notice') {
    const roots = (!query.id || query.id === 'global') && !query.after ? ['global'] : [];
    return {
      ...(await withWork(db, locale, roots.length ? await noticeFields(db, language) : [], true)),
      scan: { ...query, roots, next: null },
    };
  }
  if (query?.kind === 'marketing') {
    const { fields, roots, next } = await marketingFields(db, language, query);
    return {
      ...(await withWork(db, locale, fields, true)),
      scan: { ...query, roots, next },
    };
  }
  if (query?.kind === 'service') {
    const roots =
      (!query.id || query.id === 'global') && !query.after ? ['global'] : [];
    const result = isLocale(locale)
      ? await legacyServices(db, locale)
      : await withWork(db, locale, await serviceFields(db, language), true);
    return {
      ...coverage(
        roots.length
          ? result.rows.map(r => ({ ...r, owner: 'service:global' }))
          : [],
      ),
      scan: { ...query, roots, next: null },
    };
  }
  if (query?.kind === 'search') {
    const roots =
      (!query.id || query.id === 'global') && !query.after ? ['global'] : [];
    const fields = roots.length
      ? await promptFields(db, locale, language.source)
      : [];
    return {
      ...(await withWork(db, locale, fields, true)),
      scan: { ...query, roots, next: null },
    };
  }
  if (query?.kind === 'merch') {
    const list = query.id
      ? [query.id]
      : [
          ...(!query.after ? ['global'] : []),
          ...(
            await db.homeRelease.findMany({
              where: {
                id:
                  query.after && query.after !== 'global'
                    ? { gt: query.after }
                    : undefined,
                publishedAt: { not: null },
                withdrawnAt: null,
                endsAt: { gt: now },
              },
              orderBy: { id: 'asc' },
              select: { id: true },
              take: query.limit + 1,
            })
          ).map(r => r.id),
        ];
    const roots = list.slice(0, query.limit);
    const scan = {
      ...query,
      roots,
      next: list.length > roots.length ? (roots.at(-1) ?? null) : null,
    };
    if (isLocale(locale))
      return { ...(await inventoryLegacyMerch(db, locale, roots)), scan };
    const items = await merchFields(db, locale, language.source, roots);
    if (store && roots.includes('global'))
      for (const field of ['siteName', 'description'] as const) {
        const original =
            (field === 'siteName' ? store.siteName : store.siteDescription) ??
            '',
          text = language[field] ?? '';
        if (original || text)
          items.push({
            field,
            resource: 'settings:global',
            locale,
            sourceLocale: language.source,
            original,
            text,
            sourceVersion: version(original),
            published: language.state === 'published' && !!text,
            editor: settings,
            required: !!original,
          });
      }
    const rows = items.flatMap(f => {
      const root = /^(release|hero):/.test(f.resource)
        ? f.resource.split(':')[1]
        : 'global';
      return roots.includes(root) ? [{ ...f, owner: 'merch:' + root }] : [];
    });
    return {
      ...(await withWork(db, locale, rows, true)),
      scan,
    };
  }
  if (query) {
    const page = await catalogPage(db, locale, language.source, query);
    return {
      ...(await withWork(db, locale, page.entries, true)),
      scan: page.scan,
    };
  }
  const other = locale === 'en-US' ? 'zh-CN' : 'en-US';
  const entries: Field[] = [];
  function add(
    editor: string,
    resource: string,
    field: string,
    source: unknown,
    target: unknown,
    published = true,
    translatedFrom?: string,
  ) {
    const original = str(source),
      text = str(target);
    if (!original.trim() && !text.trim()) return;
    entries.push({
      editor,
      resource,
      field,
      locale,
      original,
      text,
      sourceLocale:
        resource === 'settings:global'
          ? language?.source
          : /^(search|prompt|page):/.test(resource)
            ? other
            : undefined,
      sourceVersion: version(original),
      required: !!original.trim(),
      published: published && !!text.trim(),
      translatedFrom,
    });
  }
  if (store) {
    add(
      settings,
      'settings:global',
      'siteName',
      store.siteName,
      language?.siteName,
      language?.state === 'published',
    );
    add(
      settings,
      'settings:global',
      'description',
      store.siteDescription,
      language?.description,
      language?.state === 'published',
    );
  }
  const categories = await db.category.findMany({
    where: { isActive: true },
    select: categoryCopy,
  });
  const products = await db.product.findMany({
    where: liveProducts(now),
    select: productCopy(true),
  });
  const catalog = (
    [
      ['product', products],
      ['category', categories],
    ] as const
  ).flatMap(([kind, roots]) =>
    roots.flatMap(row =>
      describeFields(
        { editor: productEditor, kind, id: row.id },
        collectFields(kind, [row]),
        locale,
        language.source,
      ),
    ),
  );
  for (const field of await loadCatalogCopy(db, locale, catalog)) {
    // Only preparation links use the restricted editor. Keep public review actions.
    entries.push({ ...field, owner: undefined });
  }
  entries.push(
    ...(await promptFields(db, locale, language.source)).map(f => ({
      ...f,
      owner: undefined,
    })),
  );
  if (!isLocale(locale)) {
    entries.push(...await noticeFields(db, language));
    entries.push(...(await marketingFields(db, language)).fields);
    entries.push(...(await serviceFields(db, language)));
    entries.push(...(await merchFields(db, locale, language.source)));
    return withWork(db, locale, entries);
  }
  const active = await db.homeConfig.findFirst({
    where: { isActive: true },
    orderBy: { updatedAt: 'desc' },
  });
  const modules = (raw: unknown, scope: string) => {
    for (const entry of Array.isArray(raw) ? raw : []) {
      const result = moduleSchema.safeParse(entry);
      if (!result.success) continue;
      const m = result.data;
      if (
        !Object.hasOwn(fields, m.type) ||
        m.config.enabled === false ||
        m.config.confirmed === false
      )
        continue;
      for (const field of fields[m.type as keyof typeof fields])
        if (field !== 'imageUrl')
          add(
            home,
            `${scope}:${m.id}`,
            field,
            str(m.config[field]) || m.translations?.[other]?.[field],
            m.translations?.[locale]?.[field],
          );
    }
  };
  modules(active?.modules, 'module');
  for (const snapshot of await db.homeRelease.findMany({
    where: {
      publishedAt: { not: null },
      withdrawnAt: null,
      endsAt: { gt: now },
    },
    select: { id: true, modules: true, banners: true },
  })) {
    const release = await reviewedRelease(db, snapshot);
    modules(release.modules, `release:${release.id}`);
    for (const entry of Array.isArray(release.banners) ? release.banners : []) {
      const banner = z
        .object({
          id: z.string(),
          altText: z.string().nullable(),
          translations: translationsSchema,
        })
        .safeParse(entry);
      if (!banner.success) continue;
      const { id, altText, translations } = banner.data;
      for (const field of ['altText', 'buttonText'] as const)
        add(
          home,
          `hero:${release.id}:${id}`,
          field,
          (field === 'altText' && altText) || translations[other]?.[field],
          translations[locale]?.[field],
        );
    }
  }
  const copies = new Map(
    (await db.campaignCopy.findMany()).map(r => [
      r.resource,
      translationsSchema.safeParse(r.translations).data,
    ]),
  );
  const campaignLocale = locale;
  function campaign(
    kind: 'banner' | 'announcement' | 'detail' | 'brand',
    editor: string,
    resource: string,
    raw: Record<string, unknown>,
  ) {
    const copy = copies.get(resource);
    for (const field of fields[kind])
      if (field !== 'imageUrl')
        add(
          editor,
          resource,
          field,
          str(raw[field]) || copy?.[other]?.[field],
          copy?.[campaignLocale]?.[field],
        );
  }
  for (const b of await db.homeBanner.findMany({
    where: { isActive: true },
    select: { id: true, altText: true },
  }))
    campaign('banner', home + '/banners', `banner:${b.id}`, b);
  for (const a of await db.announcement.findMany({
    where: { isActive: true },
    select: { id: true, title: true, content: true },
  }))
    campaign('announcement', settings, `announcement:${a.id}`, a);
  campaign('detail', settings, 'detail', {});
  campaign('brand', footer, 'brand', {});
  for (const section of await db.footerSection.findMany({
    where: { isActive: true },
    include: { links: { where: { isActive: true } } },
  })) {
    add(
      footer,
      `section:${section.id}`,
      'title',
      section.title,
      locale === 'en-US' ? section.titleEn : section.titleZh,
    );
    for (const l of section.links)
      add(
        footer,
        `link:${l.id}`,
        'name',
        l.name,
        locale === 'en-US' ? l.nameEn : l.nameZh,
      );
  }
  const policies = await db.serviceRelease.findMany({
    where: {
      slug: { in: [...editableTopics] },
      locale: { in: [other, locale] },
    },
    select: {
      scope: true,
      locale: true,
      slug: true,
      approved: true,
      publishedVersion: true,
      draft: true,
    },
  });
  for (const p of policies.filter(
    r => r.locale === other && r.publishedVersion,
  )) {
    const t = policies.find(
      r => r.scope === p.scope && r.locale === locale && r.slug === p.slug,
    );
    p.approved.forEach((s, i) =>
      add(
        footer,
        `policy:${p.scope}:${p.slug}`,
        String(i),
        s,
        t?.publishedVersion ? t.approved[i] : t?.draft[i],
        !!t?.publishedVersion,
      ),
    );
  }
  const pages = await db.storePage.findMany({
    where: { published: { not: null } },
    include: {
      versions: {
        select: { version: true, title: true, body: true, alt: true },
      },
    },
  });
  for (const p of pages.filter(p => p.locale === other)) {
    const t = pages.find(
      r => r.scope === p.scope && r.locale === locale && r.slug === p.slug,
    );
    const src = p.versions.find(v => v.version === p.published),
      dest = t?.versions.find(v => v.version === t.published);
    for (const field of ['title', 'body', 'alt'] as const)
      add(footer, `page:${p.id}`, field, src?.[field], dest?.[field]);
  }
  const offers = await db.coupon.findMany({
    where: {
      promotion: { not: Prisma.DbNull },
      isActive: true,
      expiresAt: { gt: now },
    },
    select: { id: true, promotion: true },
  });
  for (const offer of offers) {
    const copy = promotion.parse(offer.promotion);
    for (const field of ['title', 'description', 'tag'] as const)
      add(
        '/admin/promotions',
        `promotion:${offer.id}`,
        field,
        copy[other][field],
        copy[locale][field],
      );
  }
  return withWork(db, locale, entries);
}

async function legacyServices(
  db: Prisma.TransactionClient,
  locale: string,
): Promise<Awaited<ReturnType<typeof withWork>>> {
  const result = await inventory(db, locale);
  return coverage(result.rows.filter(r => serviceKind.test(r.resource)));
}
async function inventoryLegacyMerch(
  db: Prisma.TransactionClient,
  locale: string,
  roots: string[],
): Promise<Awaited<ReturnType<typeof withWork>>> {
  // The legacy inventory already includes live verification and work revisions.
  const { rows } = await inventory(db, locale);
  return coverage(
    rows.flatMap(r => {
      if (
        !merchandisingKind.test(r.resource) &&
        r.resource !== 'settings:global'
      )
        return [];
      const root = /^(release|hero):/.test(r.resource)
        ? r.resource.split(':')[1]
        : 'global';
      return roots.includes(root) ? [{ ...r, owner: 'merch:' + root }] : [];
    }),
  );
}
async function withWork(
  db: Prisma.TransactionClient,
  locale: Locale,
  entries: Field[],
  scoped = false,
) {
  const work = new Map(
    (
      await db.translationWork.findMany({
        where: {
          locale,
          resource: scoped
            ? { in: [...new Set(entries.map(f => f.resource))] }
            : undefined,
        },
      })
    ).map(t => [identity(t.resource, t.field), t]),
  );
  return coverage(
    entries.map(f => {
      const task = work.get(identity(f.resource, f.field));
      const liveVersion = version([f.text, f.published, f.translatedFrom]);
      const current = task?.liveVersion === liveVersion;
      const confirmed = task?.verifiedLive === liveVersion;
      const candidate = task?.draft ?? '';
      const stale =
        !!task && (!current || task.sourceVersion !== f.sourceVersion);
      const review = candidate ? task?.state : undefined;
      const translatedFrom = confirmed
        ? (task.verifiedSource ?? undefined)
        : f.translatedFrom;
      return {
        ...f,
        translatedFrom,
        liveVersion,
        pendingMachine: task?.state === 'pending',
        preparationKey: task?.preparationKey,
        locked: task?.locked ?? Boolean(f.text),
        origin: task?.origin ?? (f.text ? 'legacy' : 'missing'),
        candidate,
        review,
        stale,
        key: version([f.resource, f.field, locale]),
        revision: version([f.sourceVersion, liveVersion, task?.revision]),
        catalog: f.editor === productEditor,
      };
    }),
  );
}
