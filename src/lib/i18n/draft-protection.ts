const copy: Record<string, string[]> = {
  product: ['name', 'shortDesc', 'description', 'metaTitle', 'metaDesc'],
  category: ['name', 'description'],
  prompt: ['label', 'aliases'],
  search: ['placeholder'],
  module: ['title', 'description', 'subtitle', 'buttonText'],
  banner: ['altText', 'buttonText'],
  announcement: ['title', 'content'],
  section: ['title'],
  link: ['name'],
  page: ['title', 'body', 'alt'],
};
export function allowedDraft(f: {
  resource: string;
  field: string;
  status: string;
  required: boolean;
  candidate: string;
  published: boolean;
  text: string;
}) {
  const kind = f.resource.split(':')[0];
  return (
    Object.hasOwn(copy, kind) &&
    copy[kind].includes(f.field) &&
    f.required &&
    !f.candidate &&
    (!f.text || f.published) &&
    ['missing', 'stale'].includes(f.status)
  );
}

const glossary = ['IKEA', 'BILLY', 'YOYO'];
// Never trust the provider to copy markup or identifiers back verbatim.
export function protect(original: string, terms: string[]) {
  if (/[⟦⟧]/.test(original)) throw Error('FORMAT');
  const names = [...new Set([...glossary, ...terms])]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const structure =
    /<(?:[^<>"']|"[^"]*"|'[^']*')*>|\$?\{\{?[^{}]*\}\}?|%(?:\d+\$)?[sdfi]|&(?:#?\w+);|https?:\/\/[^\s<>]+|\r?\n/;
  const tokens = new RegExp(
    `${structure.source}|${names.join('|')}|\\b[A-Z0-9][A-Z0-9_-]*\\d[A-Z0-9_-]*\\b`,
    'gi',
  );
  const parts: string[] = [];
  const text = original.replace(tokens, t => `⟦${parts.push(t) - 1}⟧`);
  if (/[<>{}]/.test(text)) throw Error('FORMAT');
  return {
    text,
    restore(reply: string) {
      let index = 0;
      const plain = reply.replace(/⟦\d+⟧/g, key => {
        if (key !== `⟦${index++}⟧`) throw Error('FORMAT');
        return '';
      });
      if (
        index !== parts.length ||
        /[⟦⟧<>{}]/.test(plain) ||
        structure.test(plain) ||
        !reply.trim()
      )
        throw Error('FORMAT');
      return reply.replace(/⟦(\d+)⟧/g, (_, i) => parts[Number(i)]);
    },
  };
}
