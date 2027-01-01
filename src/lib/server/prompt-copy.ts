import type { Prisma } from '@prisma/client';
import type { Field } from '../i18n/coverage';
import { isLocale } from '../i18n/locale';
import { directory } from '../i18n/publication';
import {
  ambiguous,
  storedPromptSchema,
  type PromptConfig,
  type PromptItem,
} from '../products/prompts';
import { version } from './catalog-content';
import { identifyPrompts } from './prompt-identity';
import { liveProducts } from './catalog-inventory';

type DB = Prisma.TransactionClient;
const resources = (config: PromptConfig) => [
  'search:global',
  ...config.items.map(i => 'prompt:' + i.id),
];
const key = (resource: string, field: string) => resource + '/' + field;
// The request never provides the field list or the intent. Reordering is not a change of intent.
function copy(
  config: PromptConfig,
  locale: string,
  source: string | undefined,
) {
  const fields: Field[] = [];
  const src = source === 'en-US' ? 'en' : source === 'zh-CN' ? 'zh' : null;
  const dst = locale === 'en-US' ? 'en' : locale === 'zh-CN' ? 'zh' : null;
  function add(
    item: PromptItem | undefined,
    field: 'placeholder' | 'label' | 'aliases',
    context: string,
  ) {
    const read = (lang: 'zh' | 'en' | null) =>
      !lang
        ? ''
        : !item
          ? config[lang]
          : field === 'aliases'
            ? item[`${lang}Aliases`]
            : item[lang];
    const original = read(src),
      text = read(dst);
    if (!original && !text) return;
    fields.push({
      editor: '/admin/settings',
      owner: 'search:global',
      resource: item ? 'prompt:' + item.id : 'search:global',
      field,
      locale,
      original,
      text,
      context,
      sourceLocale: source,
      sourceVersion: dst
        ? version(original)
        : version([
            source,
            original,
            item?.kind,
            item?.target,
            item?.country,
            !!item?.recommend,
          ]),
      required: !!original,
      published: !!text,
    });
  }
  add(undefined, 'placeholder', '搜索提示');
  for (const item of config.items) {
    if (!item.enabled) continue;
    const title = `${item.zh || item.en} · ${item.country || '全球'}`;
    add(item, 'label', title + ' · 名称');
    if (!item.recommend) add(item, 'aliases', title + ' · 别名');
  }
  return fields;
}
export async function promptFields(db: DB, locale: string, source?: string) {
  const saved = await db.searchPromptConfig.findUnique({
    where: { id: 'global' },
  });
  const parsed = storedPromptSchema.safeParse(saved?.config);
  if (!parsed.success) return [];
  const config = identifyPrompts(parsed.data);
  const ids = (kind: string) =>
    config.items.filter(i => i.kind === kind && i.enabled).map(i => i.target);
  const products = await db.product.findMany({
    where: { ...liveProducts(new Date()), id: { in: ids('product') } },
    select: { id: true },
  });
  const categories = await db.category.findMany({
    where: { isActive: true, id: { in: ids('category') } },
    select: { id: true },
  });
  config.items = config.items.filter(
    i =>
      i.kind === 'keyword' ||
      (i.kind === 'product' ? products : categories).some(
        r => r.id === i.target,
      ),
  );
  const fields = copy(
    config,
    locale,
    isLocale(locale) ? (locale === 'en-US' ? 'zh-CN' : 'en-US') : source,
  );
  if (!isLocale(locale)) {
    const rows = await db.catalogTranslation.findMany({
      where: { locale, resource: { in: resources(config) }, published: true },
    });
    for (const f of fields) {
      const t = rows.find(
        r => r.resource === f.resource && r.field === f.field,
      );
      if (t) {
        f.text = t.text;
        f.published = true;
        f.translatedFrom = t.sourceVersion;
      }
    }
  }
  return fields;
}
export async function projectPrompts(
  db: DB,
  config: PromptConfig,
  publicOnly = true,
) {
  const s = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true },
  });
  const languages = directory(s?.languageDirectory);
  const extended = languages.editable.filter(
    e => !isLocale(e.code) && (!publicOnly || e.state === 'published'),
  );
  const result: PromptConfig = {
    ...config,
    items: config.items.map(i => ({ ...i })),
  };
  if (extended.length) {
    const rows = await db.catalogTranslation.findMany({
      where: {
        resource: { in: resources(config) },
        published: true,
        locale: { in: extended.map(e => e.code) },
      },
    });
    for (const { code, source } of extended) {
      const fields = new Map(
        copy(config, code, source).map(f => [
          key(f.resource, f.field),
          f.sourceVersion,
        ]),
      );
      const values = new Map(
        rows
          .filter(
            r =>
              r.locale === code &&
              fields.get(key(r.resource, r.field)) === r.sourceVersion,
          )
          .map(r => [key(r.resource, r.field), r.text]),
      );
      (result.localized ??= {})[code] = {
        placeholder: values.get('search:global/placeholder'),
      };
      for (const i of result.items) {
        const label = values.get('prompt:' + i.id + '/label');
        if (label)
          (i.localized ??= {})[code] = {
            label,
            aliases: values.get('prompt:' + i.id + '/aliases'),
          };
      }
    }
  }
  if (publicOnly)
    for (const i of result.items) {
      if (!languages.available.includes('zh-CN')) i.zhAliases = '';
      if (!languages.available.includes('en-US')) i.enAliases = '';
    }
  return result;
}
export async function aliasesConflict(db: DB, config: PromptConfig) {
  return ambiguous((await projectPrompts(db, config, false)).items);
}
