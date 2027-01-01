import { validatedPolicy } from './translation-memory';
import { isLocale } from '../i18n/locale';
import { promotion } from '../promotion';
import type { Prisma } from '@prisma/client';
import { translationsSchema } from '../i18n/campaign';
import { languageEntries } from '../i18n/publication';
import { pageInput } from '../navigation/store-pages';
import { configSchema, storedPromptSchema } from '../products/prompts';
import { offerKind } from './offer-copy';
import { serviceOverlay } from './service-copy';
import { merchandisingKind } from './merchandising';
import { aliasesConflict } from './prompt-copy';
import { identifyPrompts } from './prompt-identity';
import { version } from './catalog-content';
import type { inventory } from './translation-inventory';

type DB = Prisma.TransactionClient;
export type ReviewRow = Awaited<ReturnType<typeof inventory>>['rows'][number];
export class FieldError extends Error {}

async function publishPage(
  db: DB,
  id: string,
  row: ReviewRow,
  text: string,
  author: string,
) {
  const source = await db.storePage.findUniqueOrThrow({ where: { id } });
  const { scope, slug } = source;
  const locale = row.locale;
  const target = await db.storePage.findUnique({
    where: { scope_locale_slug: { scope, locale, slug } },
    include: { versions: true },
  });
  const live = target?.versions.find(v => v.version === target.published);
  // A translation is not authorization to enable navigation, publish a new page or release its draft.
  if (!target || !live || target.revision !== target.published)
    throw new FieldError('PAGE');
  const { title, body, image, alt, header, footer, order } = live;
  const content = {
    title,
    body,
    image,
    alt,
    header,
    footer,
    order,
    [row.field]: text,
  };
  pageInput.parse({ slug, locale, scope, ...content });
  const next = target.revision + 1;
  await db.storePage.update({
    where: {
      id: target.id,
      revision: target.revision,
      published: target.published,
    },
    data: {
      revision: next,
      published: next,
      versions: { create: { ...content, author, version: next } },
    },
  });
}
const kindNotice = (resource: string) => resource.startsWith('notice:');
async function writeField(
  db: DB,
  row: ReviewRow,
  text: string,
  operator: string,
) {
  const { resource, field, locale, sourceVersion } = row;
  const [kind, id] = resource.split(':');
  if (kindNotice(resource) && (text.length > (field === 'title' ? 150 : 2000) || (field === 'title' && /[\r\n]/.test(text))))
    throw new FieldError('FORMAT');
  if (
    offerKind.test(resource) &&
    (text.length >
      ({ title: 100, description: 500, tag: 32, subject: 150, body: 20000 }[
        field
      ] ?? 0) ||
      (field === 'subject' && /[\r\n]/.test(text)))
  )
    throw new FieldError('FORMAT');
  const en = locale === 'en-US';
  if (
    serviceOverlay.test(resource) &&
    text.length >
      (field === 'body'
        ? 20000
        : field === 'alt'
          ? 200
          : kind === 'page'
            ? 80
            : 200)
  )
    throw new FieldError('FORMAT');
  if (
    row.catalog ||
    (!isLocale(locale) &&
      (kindNotice(resource) || offerKind.test(resource) ||
        serviceOverlay.test(resource) ||
        merchandisingKind.test(resource)))
  ) {
    if (
      merchandisingKind.test(resource) &&
      text.length >
        (kind === 'announcement' ? (field === 'title' ? 120 : 500) : 1000)
    )
      throw new FieldError('FORMAT');
    const ref = { resource, field, locale };
    const data = { text, sourceVersion, published: true, source: false };
    await db.catalogTranslation.upsert({
      where: { resource_field_locale: ref },
      create: { ...ref, ...data },
      update: data,
    });
  } else if (kind === 'settings') {
    const s = await db.systemSettings.findUniqueOrThrow({
      where: { id: 'global' },
    });
    const entries = languageEntries.parse(s.languageDirectory);
    const entry = entries.find(
      e => e.code === locale && e.state === 'published',
    );
    if (!entry) throw new FieldError('LANGUAGE');
    entry[field === 'siteName' ? 'siteName' : 'description'] = text;
    await db.systemSettings.update({
      where: { id: 'global' },
      data: { languageDirectory: languageEntries.parse(entries) },
    });
  } else if ((kind === 'prompt' || kind === 'search') && !isLocale(locale)) {
    if (text.length > (field === 'aliases' ? 256 : 80))
      throw new FieldError('FORMAT');
    const ref = { resource, field, locale };
    const data = { text, sourceVersion, published: true, source: false };
    await db.catalogTranslation.upsert({
      where: { resource_field_locale: ref },
      create: { ...ref, ...data },
      update: data,
    });
    const saved = await db.searchPromptConfig.findUniqueOrThrow({
      where: { id: 'global' },
    });
    if (
      await aliasesConflict(
        db,
        identifyPrompts(storedPromptSchema.parse(saved.config)),
      )
    )
      throw new FieldError('ALIAS');
  } else if (!isLocale(locale)) {
    throw new FieldError('LANGUAGE');
  } else if (kind === 'promotion') {
    const saved = await db.coupon.findUniqueOrThrow({ where: { id } });
    const copy = promotion.parse(saved.promotion);
    const updated = promotion.parse({
      ...copy,
      [locale]: { ...copy[locale], [field]: text },
    });
    await db.coupon.update({
      where: { id, updatedAt: saved.updatedAt },
      data: {
        promotion: updated,
        name: updated['zh-CN'].title,
        description: updated['zh-CN'].description,
      },
    });
  } else if (kind === 'policy' || kind === 'payment') {
    if (!row.published || row.text !== text) throw new FieldError('POLICY');
  } else if (kind === 'page') await publishPage(db, id, row, text, operator);
  else if (kind === 'prompt' || kind === 'search') {
    const saved = await db.searchPromptConfig.findUniqueOrThrow({
      where: { id: 'global' },
    });
    const config = identifyPrompts(storedPromptSchema.parse(saved.config));
    if (kind === 'search') config[en ? 'en' : 'zh'] = text;
    else {
      const item = config.items.find(i => i.id === id);
      if (!item) throw new FieldError('STALE');
      item[
        field === 'label' ? (en ? 'en' : 'zh') : en ? 'enAliases' : 'zhAliases'
      ] = text;
    }
    if (await aliasesConflict(db, config)) throw new FieldError('ALIAS');
    await db.searchPromptConfig.update({
      where: { id: 'global', revision: saved.revision },
      data: { config: configSchema.parse(config), revision: { increment: 1 } },
    });
  } else if (kind === 'link' || kind === 'section') {
    if (text.length > 200) throw new FieldError('FORMAT');
    if (kind === 'section')
      await db.footerSection.update({
        where: { id },
        data: en ? { titleEn: text } : { titleZh: text },
      });
    else
      await db.footerLink.update({
        where: { id },
        data: en ? { nameEn: text } : { nameZh: text },
      });
  } else {
    const patch = (values: unknown) => {
      const old = translationsSchema.parse(values ?? {});
      return translationsSchema.parse({
        ...old,
        [locale]: { ...old[locale], [field]: text },
      });
    };
    if (kind === 'module') {
      const saved = await db.homeConfig.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { updatedAt: 'desc' },
      });
      const modules = saved.modules;
      if (!Array.isArray(modules)) throw new FieldError('STALE');
      const selected = modules.filter(
        m =>
          m &&
          typeof m === 'object' &&
          !Array.isArray(m) &&
          `module:${m.id}` === resource,
      );
      const m = selected[0];
      if (
        selected.length !== 1 ||
        !m ||
        typeof m !== 'object' ||
        Array.isArray(m)
      )
        throw new FieldError('STALE');
      m.translations = patch(m.translations);
      await db.homeConfig.update({
        where: { id: saved.id, updatedAt: saved.updatedAt },
        data: { modules },
      });
    } else if (kind === 'hero' || kind === 'release') {
      // The decision itself is the pointer for immutable releases.
      patch({});
    } else if (['banner', 'announcement', 'brand', 'detail'].includes(kind)) {
      const old = await db.campaignCopy.findUnique({ where: { resource } });
      const translations = patch(old?.translations);
      await db.campaignCopy.upsert({
        where: { resource },
        create: { resource, translations },
        update: { translations, revision: { increment: 1 } },
      });
    } else throw new FieldError('UNSUPPORTED');
  }
}
export async function recordDecision(
  db: DB,
  row: Pick<
    ReviewRow,
    'key' | 'resource' | 'field' | 'locale' | 'sourceVersion' | 'origin'
  >,
  operator: string,
  action: string,
  text: string,
  restoredFrom?: number,
) {
  const { key, resource, field, locale, sourceVersion } = row;
  return db.translationDecision.create({
    data: {
      key,
      origin: row.origin,
      resource,
      field,
      locale,
      sourceVersion,
      operator,
      action,
      text,
      restoredFrom,
    },
  });
}
export async function publishTranslation(
  db: DB,
  row: ReviewRow,
  operator: string,
  text: string,
  restoredFrom?: number,
) {
  const { resource, field, locale, sourceVersion } = row;
  if (!restoredFrom && row.locked && row.origin !== 'manual')
    throw new FieldError('LOCKED');
  if (row.published && row.text && row.text !== text) {
    const last = await db.translationDecision.findFirst({
      where: { key: row.key, action: { in: ['publish', 'restore', 'prior'] } },
      orderBy: { id: 'desc' },
    });
    if (last?.text !== row.text || last.sourceVersion !== sourceVersion)
      await recordDecision(
        db,
        { ...row, sourceVersion: row.translatedFrom ?? '' },
        operator,
        'prior',
        row.text,
      );
  }
  const input =
    row.catalog ||
    row.preparationKey ||
    kindNotice(resource) || offerKind.test(resource) ||
    serviceOverlay.test(resource)
      ? await validatedPolicy(db, row, text)
      : null;
  if (
    !restoredFrom &&
    row.origin !== 'manual' &&
    row.preparationKey &&
    row.preparationKey !== input?.key
  )
    throw new FieldError('STALE');
  await writeField(db, row, text, operator);
  const decision = await recordDecision(
    db,
    restoredFrom ? { ...row, origin: 'restore' } : row,
    operator,
    restoredFrom ? 'restore' : 'publish',
    text,
    restoredFrom,
  );
  if (row.catalog && !restoredFrom && input?.indexable)
    await db.translationDecision.update({
      where: { id: decision.id },
      data: { memoryKey: input.key },
    });
  const ref = { resource, field, locale };
  const liveVersion = version([
    text,
    true,
    row.catalog ||
    (!isLocale(locale) &&
      (kindNotice(resource) || offerKind.test(resource) ||
        serviceOverlay.test(resource) ||
        /^(prompt|search):/.test(resource) ||
        merchandisingKind.test(resource)))
      ? sourceVersion
      : undefined,
  ]);
  const data = {
    preparationKey: null,
    locked: true,
    origin: restoredFrom ? 'restore' : row.origin,
    operator,
    liveVersion,
    sourceVersion,
    verifiedSource: sourceVersion,
    verifiedLive: liveVersion,
    draft: null,
    state: 'verified',
  };
  await db.translationWork.upsert({
    where: { resource_field_locale: ref },
    create: { ...ref, ...data },
    update: { ...data, revision: { increment: 1 } },
  });
  return decision;
}
