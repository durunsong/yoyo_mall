// Shared by the Next server and the standalone Node translation worker.
import { releaseDraft } from './agreements';
import { isAgreement } from '../agreements';
import { isLocale } from '../i18n/locale';
import { version } from './catalog-content';
import type { Entry } from '../i18n/publication';
import { protect } from '../i18n/draft-protection';
import type { ServiceRelease, FooterContact } from '@prisma/client';
import type { Locale } from '@/lib/i18n/locale';
import {
  topics,
  editableTopics,
  type PolicySlug,
} from '@/lib/navigation/support';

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
const approval = {
  source: 'operator-2026-12-29-production-config',
  enabled: true,
};
const reviewed: ServiceReview = {
  policies: {
    'zh-CN': {
      shipping: {
        ...approval,
        area: '当前可配送地区为中国大陆、美国、德国和澳大利亚。',
        fees: '商品以美元计价。结算时按目的地计算运费、税费、关税和保险。当前四个市场税率为 6%，关税和保险为 0，标准配送运费为 0。最终金额以下单时报价为准，报价有效期 300 秒。',
        timing: '当前运区未配置固定送达天数。下单后可在订单中查看履约进度。',
      },
      returns: {
        ...approval,
        conditions:
          '退换申请期限为系统设置的 30 天。申请时需提供可核对的订单信息。',
        steps:
          '请通过联系我们页面提交订单号、商品和退换原因。审核结果以订单处理记录为准。',
      },
      privacy: {
        ...approval,
        text: '为完成注册、登录、收货和订单履约，商城会处理账户信息、收货地址和订单记录。服务页面只展示经过核验的联系方式。',
      },
      terms: {
        ...approval,
        text: '下单前请确认商品、数量和收货地址。订单金额以结算报价为准。库存不足或商品下架时无法完成购买。',
      },
    },
    'en-US': {
      shipping: {
        ...approval,
        area: 'Delivery is currently available to mainland China, the United States, Germany, and Australia.',
        fees: 'Prices are listed in USD. Checkout calculates shipping, tax, duty, and insurance for the destination. All four markets currently use a 6% tax rate, 0 duty, 0 insurance, and 0 standard shipping. The payable total is the quote shown at checkout, valid for 300 seconds.',
        timing:
          'No fixed delivery-day window is configured. After ordering, fulfillment progress is shown on the order.',
      },
      returns: {
        ...approval,
        conditions:
          'Return requests follow the store setting of 30 days and require verifiable order details.',
        steps:
          'Submit the order number, item, and reason through the contact page. The order record is the source of the review result.',
      },
      privacy: {
        ...approval,
        text: 'The store processes account details, shipping addresses, and order records to support sign-in, delivery, and fulfillment. Service pages only show verified contact details.',
      },
      terms: {
        ...approval,
        text: 'Confirm the item, quantity, and shipping address before ordering. The payable amount is the checkout quote. Unavailable or unpublished items cannot be purchased.',
      },
    },
  },
  contacts: [
    {
      source: 'operator-2026-12-29-qq-email',
      enabled: true,
      id: 'contact-email',
      updatedAt: '2026-12-29T10:48:16.917Z',
    },
  ],
};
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
export function usable({ type, value }: Contact) {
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
type Binding =
  'approvedFrom' | 'approvedRevision' | 'draftFrom' | 'draftRevision';
type Release = Omit<ServiceRelease, Binding> &
  Partial<Pick<ServiceRelease, Binding>>;
type Slug = (typeof editableTopics)[number];
export function intact(original: string[], text: string[]) {
  try {
    return (
      original.length === text.length &&
      original.every((s, i) => protect(s, []).valid(text[i]))
    );
  } catch {
    return false;
  }
}
export function sourceBinding(
  releases: Release[],
  scope: string,
  from: string | undefined,
  slug: Slug,
  lines?: string[],
) {
  if (!isLocale(from) || !lines?.length) return;
  const release = releases.find(
    r => r.scope === scope && r.locale === from && r.slug === slug,
  );
  // A bundled approval has no database revision. Its exact text is the version.
  return {
    from,
    revision:
      release?.publishedVersion?.toString() ??
      version([scope, from, slug, lines]),
    lines,
  };
}
export function servicePublication<T extends Contact>(
  rows: T[],
  review = reviewed,
  releases: Release[] = [],
  scope = 'store',
  languages?: Entry[],
) {
  const policies: Record<
    Locale,
    Partial<Record<keyof typeof topics, string[]>>
  > = {
    'en-US': {},
    'zh-CN': {},
  };
  const blockers: string[] = [];
  for (const locale of ['en-US', 'zh-CN'] as const) {
    for (const slug of editableTopics) {
      const release = releases.find(
        item =>
          item.scope === scope && item.slug === slug && item.locale === locale,
      );
      const required = slug !== 'help' && slug !== 'faq';
      // null = only a draft, 0 = explicitly withdrawn (never resurrect an older approval).
      if (release && release.publishedVersion !== null) {
        const approved = isAgreement(slug)
          ? releaseDraft(slug, release.approved)
          : release.approved;
        if (
          release.publishedVersion > 0 &&
          release.publishedVersion <= release.revision &&
          release.source.trim() &&
          approved.length === topics[slug].length &&
          approved.every(value => value.trim())
        )
          policies[locale][slug] = approved;
        else if (required) blockers.push(`${locale} / ${slug}：审批已失效`);
        continue;
      }
      if (!required) continue;
      if (scope !== 'store') {
        blockers.push(`${locale} / ${slug}：本市场未核准`);
        continue;
      }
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
  const targets =
    languages ??
    releases
      .filter(r => r.scope === scope && r.approvedFrom)
      .map(r => ({ code: r.locale, source: r.approvedFrom! }));
  for (const { code, source } of targets) {
    if (isLocale(code) || code === 'und' || Object.hasOwn(policies, code))
      continue;
    policies[code] = {};
    for (const slug of editableTopics) {
      const row = releases.find(
        r => r.scope === scope && r.locale === code && r.slug === slug,
      );
      const base = sourceBinding(
        releases,
        scope,
        source,
        slug,
        source ? policies[source]?.[slug] : undefined,
      );
      const approved =
        row && isAgreement(slug)
          ? releaseDraft(slug, row.approved)
          : row?.approved;
      if (
        approved?.length &&
        approved.every(value => value.trim()) &&
        base &&
        row?.approvedFrom === base.from &&
        row.approvedRevision === base.revision &&
        row.source.trim() &&
        row.publishedVersion &&
        row.publishedVersion > 0 &&
        row.publishedVersion <= row.revision &&
        intact(base.lines, approved)
      )
        policies[code][slug] = approved;
      else if (slug !== 'help' && slug !== 'faq')
        blockers.push(`${code} / ${slug}：缺少适用版本的业务审批`);
    }
  }
  const contacts = rows.filter(
    row => row.isActive && usable(row) && approvedContact(row),
  );
  function approvedContact(row: Contact) {
    const release = releases.find(
      item =>
        item.scope === scope &&
        item.locale === 'und' &&
        item.slug === `contact:${row.id}`,
    );
    if (release)
      return (
        release.publishedVersion === release.revision &&
        !!release.source.trim() &&
        release.approved[0] === row.updatedAt.toISOString()
      );
    return (
      scope === 'store' &&
      review.contacts.some(
        record =>
          record.enabled &&
          record.source.trim() &&
          record.id === row.id &&
          record.updatedAt === row.updatedAt.toISOString(),
      )
    );
  }
  if (!contacts.some(row => row.type === 'email' || row.type === 'phone'))
    blockers.push('缺少已核验且启用的邮箱或电话');
  return { policies, contacts, blockers };
}
