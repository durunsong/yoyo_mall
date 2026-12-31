import type { Prisma } from '@prisma/client';
import { z } from 'zod';
const tag = z.string().trim().min(1).max(40);
import { localeCode as locale } from '../i18n/publication';
const country = z.string().regex(/^[A-Z]{2}$/);
export const traits = z
  .object({
    tags: z
      .array(tag)
      .max(20)
      .transform(values => [...new Set(values)]),
    country: country.nullable(),
    locale: locale.nullable(),
  })
  .strict();
export const filters = z
  .object({
    tag: tag.optional(),
    country: country.optional(),
    locale: locale.optional(),
  })
  .strict();
export const groupFilter = filters.refine(
  f => !!(f.tag || f.locale || f.country),
);
export type Filter = z.infer<typeof filters>;
type DB = Prisma.TransactionClient;
const address = z.string().email();
export const normalized = (email: string) => email.trim().toLowerCase();
// A conflicting status on any spelling suppresses the address, even when another row is active.
export async function subscriptions(db: DB) {
  const rows = await db.newsletterSubscriber.findMany({
    select: {
      id: true,
      email: true,
      status: true,
      subscribedAt: true,
      confirmedAt: true,
      unsubscribedAt: true,
      source: true,
    },
    orderBy: [{ subscribedAt: 'desc' }, { id: 'asc' }],
  });
  const allowed = new Map<string, (typeof rows)[number]>(),
    blocked = new Set<string>();
  for (const row of rows) {
    const key = normalized(row.email);
    if (
      row.status !== 'ACTIVE' ||
      !row.confirmedAt ||
      row.unsubscribedAt ||
      !address.safeParse(key).success
    ) {
      blocked.add(key);
      allowed.delete(key);
    } else if (!blocked.has(key) && !allowed.has(key)) allowed.set(key, row);
  }
  return allowed;
}
export async function audience(db: DB, filter: Filter, only?: string[]) {
  const [people, allowed, markets] = await Promise.all([
    db.user.findMany({
      where: { role: 'CUSTOMER', ...(only ? { id: { in: only } } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        updatedAt: true,
        marketing: true,
        profile: { select: { firstName: true, lastName: true } },
        _count: { select: { orders: true } },
      },
    }),
    subscriptions(db),
    db.marketConfig.findMany({
      where: { salesEnabled: true },
      select: { countryCode: true },
    }),
  ]);
  const enabled = new Set(markets.map(m => m.countryCode));
  const members = people.filter(p => {
    const m = p.marketing;
    return (
      (!filter.tag || m?.tags.includes(filter.tag)) &&
      (!filter.country || m?.country === filter.country) &&
      (!filter.locale || m?.locale === filter.locale)
    );
  });
  const seen = new Set<string>();
  const recipients = members.flatMap(p => {
    const email = normalized(p.email),
      consent = allowed.get(email);
    if (
      !consent ||
      seen.has(email) ||
      (p.marketing?.country && !enabled.has(p.marketing.country))
    )
      return [];
    seen.add(email);
    return [
      {
        id: p.id,
        email,
        name:
          p.name ||
          [p.profile?.firstName, p.profile?.lastName].filter(Boolean).join(' '),
        country: p.marketing?.country ?? null,
        locale: p.marketing?.locale ?? null,
        orderCount: p._count.orders,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        subscriberId: consent.id,
      },
    ];
  });
  return { members: members.length, recipients };
}
