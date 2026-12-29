import 'server-only';
import type { FooterContact } from '@prisma/client';
import type { Locale } from '@/lib/i18n/locale';
import { policySlugs, type PolicySlug } from '@/lib/navigation/support';

type Approval = { source: string; enabled: boolean };
type Topics = {
  shipping: { area: string; fees: string; timing: string };
  returns: { conditions: string; steps: string };
  privacy: { text: string };
  terms: { text: string };
};
export type ServiceReview = {
  policies: Partial<
    Record<Locale, { [K in PolicySlug]?: Approval & Topics[K] }>
  >;
  contacts: (Approval & { id: string; updatedAt: string })[];
};
// Add only reviewed copy and traceable approval references here. Contact edits invalidate approval.
const reviewed: ServiceReview = { policies: {}, contacts: [] };
const fields = {
  shipping: ['area', 'fees', 'timing'],
  returns: ['conditions', 'steps'],
  privacy: ['text'],
  terms: ['text'],
} as const;
type Contact = Pick<
  FooterContact,
  'id' | 'type' | 'value' | 'isActive' | 'updatedAt'
>;
function usable({ type, value }: Contact) {
  const text = value.trim();
  if (type === 'email')
    return (
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text) &&
      text.toLowerCase() !== 'support@yoyomall.com'
    );
  if (type === 'phone')
    return (
      /^\+?[\d ().-]+$/.test(text) &&
      /^\d{7,15}$/.test(text.replace(/\D/g, '')) &&
      text.replace(/\D/g, '') !== '15551234567'
    );
  return type === 'address' && !!text && !/^123 Business Street/i.test(text);
}
export function servicePublication<T extends Contact>(
  rows: T[],
  review = reviewed,
) {
  const policies: Record<Locale, Partial<Record<PolicySlug, string[]>>> = {
    'en-US': {},
    'zh-CN': {},
  };
  const blockers: string[] = [];
  for (const locale of ['en-US', 'zh-CN'] as const) {
    for (const slug of policySlugs) {
      const item = review.policies[locale]?.[slug];
      const values: Record<string, unknown> = item ?? {};
      const paragraphs = fields[slug].map(field => {
        const value = values[field];
        return typeof value === 'string' ? value.trim() : '';
      });
      if (item?.enabled && item.source.trim() && paragraphs.every(Boolean))
        policies[locale][slug] = paragraphs;
      else
        blockers.push(
          `${locale} / ${slug}：${item?.enabled === false ? '已停用' : '缺少完整内容或审批来源'}`,
        );
    }
  }
  const contacts = rows.filter(
    row =>
      row.isActive &&
      usable(row) &&
      review.contacts.some(
        record =>
          record.enabled &&
          record.source.trim() &&
          record.id === row.id &&
          record.updatedAt === row.updatedAt.toISOString(),
      ),
  );
  if (!contacts.some(row => row.type === 'email' || row.type === 'phone'))
    blockers.push('缺少已核验且启用的邮箱或电话');
  return { policies, contacts, blockers };
}
