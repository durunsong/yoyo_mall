const copy: Record<string, string[]> = {
  attribute: ['value'],
  image: ['alt'],
  variant: ['name'],
  product: ['name', 'shortDesc', 'description', 'metaTitle', 'metaDesc'],
  category: ['name', 'description'],
  prompt: ['label', 'aliases'],
  search: ['placeholder'],
  module: ['title', 'description', 'subtitle', 'buttonText'],
  settings: ['siteName', 'description'],
  detail: [
    'shareTitle',
    'shareSubtitle',
    'recommendationsTitle',
    'recommendationsSubtitle',
    'reviewsTitle',
    'reviewsSubtitle',
  ],
  brand: ['description'],
  release: ['title', 'description', 'subtitle', 'buttonText'],
  hero: ['altText', 'buttonText'],
  banner: ['altText', 'buttonText'],
  announcement: ['title', 'content'],
  promotion: ['title', 'description', 'tag'],
  notice: ['title', 'message'],
  mail: ['subject', 'body'],
  policy: ['0', '1', '2'],
  section: ['title'],
  link: ['name'],
  page: ['title', 'body', 'alt'],
};
export function allowedCopy(kind: string, field: string) {
  return Object.hasOwn(copy, kind) && copy[kind].includes(field);
}
function eligibleSource(f: { resource: string; sourceLocale?: string | null }) {
  if (/^(promotion|mail|notice):/.test(f.resource)) return !!f.sourceLocale;
  return (
    !f.resource.startsWith('policy:') ||
    (f.resource.startsWith('policy:store:') && !!f.sourceLocale)
  );
}
export function allowedDraft(f: {
  sourceLocale?: string | null;
  resource: string;
  field: string;
  status: string;
  required: boolean;
  locked?: boolean;
  candidate: string;
  published: boolean;
  text: string;
}) {
  const kind = f.resource.split(':')[0];
  return (
    eligibleSource(f) &&
    allowedCopy(kind, f.field) &&
    f.required &&
    !f.locked &&
    !f.candidate &&
    (!f.text || f.published) &&
    ['missing', 'stale'].includes(f.status)
  );
}

// Only stale, unreviewed machine work may be refreshed automatically.
export function prepareCopy(
  row: Parameters<typeof allowedDraft>[0] & {
    origin: string;
    stale: boolean;
    pendingMachine: boolean;
    original: string;
  },
  again = false,
) {
  if (
    /^(variant|attribute):/.test(row.resource) &&
    !row.original.replace(tokens(glossary), '').match(/\p{L}/u)
  )
    return false;
  if (allowedDraft(row)) return true;
  return (
    eligibleSource(row) &&
    !row.locked &&
    row.required &&
    allowedCopy(row.resource.split(':')[0], row.field) &&
    ['machine', 'memory'].includes(row.origin) &&
    row.pendingMachine &&
    (again || row.stale)
  );
}

const glossary = ['IKEA', 'BILLY', 'YOYO'];
type Term = { id: number; term: string; target: string };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const structure =
  /<(?:[^<>"']|"[^"]*"|'[^']*')*>|\$?\{\{?[^{}]*\}\}?|%(?:\d+\$)?[sdfi]|&(?:#?\w+);|https?:\/\/[^\s<>]+|\r?\n/;
const code = /\b(?:[A-Z0-9][A-Z0-9_-]*\d[A-Z0-9_-]*|X{0,3}[SL]|M)\b/;
function tokens(names: string[]) {
  return new RegExp(
    [
      structure.source,
      ...[...new Set(names)]
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .map(escape),
      /[+-]?\d+(?:[.,]\d+)*[%％]?/.source,
      code.source,
    ].join('|'),
    'gi',
  );
}
// Rules can never replace markup, identifiers, or a built-in brand.
export function protect(original: string, terms: string[], rules: Term[] = []) {
  if (/[⟦⟧]/.test(original)) throw Error('FORMAT');
  const fixed = [...glossary, ...terms];
  const masked = original.replace(tokens(fixed), t => '⟦' + t.length + '⟧');
  const active = rules.filter(r => r.term && original.includes(r.term));
  const occupied = new Map<number, number>();
  for (const r of active) {
    if (r.target && (tokens(fixed).test(r.term) || !masked.includes(r.term)))
      throw Error(`CONFLICT:${r.id}`);
    for (
      let start = original.indexOf(r.term);
      start !== -1;
      start = original.indexOf(r.term, start + 1)
    ) {
      for (let i = start; i < start + r.term.length; i++) {
        const prior = occupied.get(i);
        if (prior !== undefined && prior !== r.id)
          throw Error(`CONFLICT:${prior},${r.id}`);
        occupied.set(i, r.id);
      }
    }
  }
  const parts: string[] = [];
  const text = original.replace(
    tokens([...fixed, ...active.map(r => r.term)]),
    t => {
      const rule = active.find(r => r.term === t);
      return `⟦${parts.push(rule?.target || t) - 1}⟧`;
    },
  );
  if (/[<>{}]/.test(text)) throw Error('FORMAT');
  const check = tokens([...fixed, ...active.flatMap(r => [r.term, r.target])]);
  function valid(candidate: string) {
    const seen: string[] = [];
    const rest = candidate.replace(check, t => {
      seen.push(t);
      return '';
    });
    return (
      !!candidate.trim() &&
      !/[⟦⟧<>{}]/.test(rest) &&
      seen.length === parts.length &&
      seen.every((t, i) => t === parts[i])
    );
  }
  return {
    text,
    parts,
    valid,
    restore(reply: string) {
      let index = 0;
      const value = reply.replace(/⟦(\d+)⟧/g, (key, i) => {
        if (key !== `⟦${index++}⟧`) throw Error('FORMAT');
        return parts[Number(i)];
      });
      if (index !== parts.length || !valid(value)) throw Error('FORMAT');
      return value;
    },
  };
}
