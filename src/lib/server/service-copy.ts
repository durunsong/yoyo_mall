import type { Prisma, FooterSection, FooterLink } from '@prisma/client';
import { directory, type Entry } from '../i18n/publication';
import { isLocale } from '../i18n/locale';
import type { Field } from '../i18n/coverage';
import { editableTopics, footerDestination } from '../navigation/support';
import { servicePublication, sourceBinding } from './service-approval';
import { version } from './catalog-content';
import { loadCatalogCopy } from './catalog-inventory';

type DB = Prisma.TransactionClient;
export const serviceKind = /^(section|link|page|policy):/;
export const serviceOverlay = /^(section|link|page):/;
export async function serviceLanguages(db: DB) {
  const settings = await db.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true },
  });
  return directory(settings?.languageDirectory).editable;
}
type Section = FooterSection & { links: FooterLink[] };
type Page = {
  id: string;
  published: number | null;
  scope: string;
  slug: string;
  title: string;
  body: string;
  alt: string;
  image: string;
};
function describe(target: Entry) {
  const { code: locale, source } = target;
  const rows: Field[] = [];
  function add(
    resource: string,
    field: string,
    original: string,
    identity: unknown,
  ) {
    if (!original.trim()) return;
    const row: Field = {
      locale,
      sourceLocale: source,
      resource,
      context: `${resource} · ${field}`,
      field,
      original,
      editor: '/admin/footer-config',
      required: true,
      published: false,
      text: '',
      sourceVersion: version([source, identity, original]),
    };
    rows.push(row);
    return row;
  }
  function navigation(sections: Section[]) {
    const en = source === 'en-US';
    for (const s of sections) {
      add(
        'section:' + s.id,
        'title',
        (en ? s.titleEn : s.titleZh) || s.title,
        s.id,
      );
      for (const l of s.links)
        if (footerDestination(l.href))
          add('link:' + l.id, 'name', (en ? l.nameEn : l.nameZh) || l.name, [
            s.id,
            l.href,
          ]);
    }
  }
  function page(p: Page) {
    for (const key of ['title', 'body', 'alt'] as const)
      add('page:' + p.id, key, p[key], [p.scope, p.slug, p.published, p.image]);
  }
  return { rows, add, page, navigation };
}
export async function serviceFields(db: DB, target: Entry) {
  const { source, code } = target;
  if (!isLocale(source)) return [];
  const copy = describe(target);
  copy.navigation(
    await db.footerSection.findMany({
      where: { isActive: true },
      include: { links: { where: { isActive: true } } },
    }),
  );
  const pages = await db.storePage.findMany({
    where: { locale: source, published: { not: null } },
    select: {
      id: true,
      scope: true,
      slug: true,
      published: true,
      versions: {
        select: {
          version: true,
          title: true,
          body: true,
          alt: true,
          image: true,
        },
      },
    },
  });
  for (const p of pages) {
    const v = p.versions.find(v => v.version === p.published);
    if (v) copy.page({ ...p, ...v });
  }
  await loadCatalogCopy(db, code, copy.rows);
  const releases = await db.serviceRelease.findMany({
    where: {
      scope: 'store',
      slug: { in: [...editableTopics] },
      locale: { in: [code, source] },
    },
  });
  const { policies } = servicePublication([], undefined, releases, 'store', [
    target,
  ]);
  for (const slug of editableTopics) {
    const base = sourceBinding(
      releases,
      'store',
      source,
      slug,
      policies[source][slug],
    );
    base?.lines.forEach((line, i) => {
      const row = copy.add(
        'policy:store:' + slug,
        String(i),
        line,
        base.revision,
      );
      const text = policies[code]?.[slug]?.[i];
      if (row && text)
        Object.assign(row, {
          text,
          published: true,
          translatedFrom: row.sourceVersion,
        });
    });
  }
  return copy.rows;
}
async function live(db: DB, locale: string, rows: Field[]) {
  const fields = await loadCatalogCopy(db, locale, rows);
  const values = new Map(
    fields
      .filter(
        f =>
          f.published && f.sourceVersion === f.translatedFrom && f.text.trim(),
      )
      .map(f => [f.resource + '/' + f.field, f.text]),
  );
  return (resource: string, field: string) =>
    values.get(resource + '/' + field);
}
export async function translatedNavigation(
  db: DB,
  target: Entry,
  sections: Section[],
) {
  const copy = describe(target);
  copy.navigation(sections);
  const get = await live(db, target.code, copy.rows);
  return sections.map(s => ({
    ...s,
    title: get('section:' + s.id, 'title') || s.title,
    links: s.links.map(l => ({
      ...l,
      name: get('link:' + l.id, 'name') || l.name,
    })),
  }));
}
// Never use unpublished layout or an incomplete translation as a route or menu entry.
export async function translatedPages<T extends Page>(
  db: DB,
  target: Entry,
  pages: T[],
) {
  const copy = describe(target);
  pages.forEach(copy.page);
  const get = await live(db, target.code, copy.rows);
  return pages.flatMap(p => {
    const key = 'page:' + p.id,
      title = get(key, 'title'),
      body = get(key, 'body'),
      alt = get(key, 'alt') ?? '';
    return title && body && (!p.image || alt)
      ? [{ ...p, locale: target.code, title, body, alt }]
      : [];
  });
}
