import type { Locale } from './locale';
export type Field = {
  resource: string;
  field: string;
  locale: Locale;
  original: string;
  sourceVersion: string;
  required: boolean;
  editor: string;
  text: string;
  published: boolean;
  translatedFrom?: string;
  review?: string;
  candidate?: string;
  stale?: boolean;
  owner?: string;
  sourceLocale?: string | null;
  context?: string;
  risk?: 'plain' | 'formatted';
  protectedTokens?: string[];
};
export function coverage<T extends Field>(inputs: T[]) {
  const rows = Array.from(
    new Map(
      inputs.map(f => [JSON.stringify([f.resource, f.field, f.locale]), f]),
    ).values(),
    f => {
      const review = f.candidate && f.stale ? 'stale' : f.review;
      let status = review ?? 'missing';
      if (f.text.trim()) {
        if (!f.translatedFrom) status = 'unverified';
        else if (f.sourceVersion !== f.translatedFrom) status = 'stale';
        else status = f.published ? 'published' : (review ?? 'draft');
      }
      return { ...f, status, review };
    },
  );
  const required = rows.filter(f => f.required);
  return {
    rows,
    total: required.length,
    complete: required.filter(f => f.status === 'published').length,
  };
}
