import { topics } from './navigation/support';

export const agreementSlugs = ['terms', 'privacy'] as const;
export type AgreementSlug = (typeof agreementSlugs)[number];
export type Agreement = { title: string; body: string };
export const maxAgreementBytes = 3 * 1024 * 1024;
export const isAgreement = (slug: string): slug is AgreementSlug =>
  agreementSlugs.some(value => value === slug);

export function completeRelease(slug: keyof typeof topics, values: string[]) {
  return (
    values.length === topics[slug].length &&
    topics[slug].every((_, i) => values[i]?.trim())
  );
}
