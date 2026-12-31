import type { Prisma } from '@prisma/client';
import { isLocale } from '../i18n/locale';
import { coverage } from '../i18n/coverage';
import { requiredIdentity, isModelCode } from '../i18n/review';
import { validatePack } from '../i18n/language-pack';
import { basePack } from './translations';
import { serviceLanguages, serviceFields } from './service-copy';
import { servicePublication } from './service-approval';
import { noticeFields } from './notice-copy';
import { marketingFields } from './offer-copy';
import { merchFields } from './merchandising';
import { promptFields } from './prompt-copy';
import { collectFields, version } from './catalog-content';
import {
  describeFields,
  loadCatalogCopy,
  productCopy,
  categoryCopy,
} from './catalog-inventory';
import { forSale } from './product-operations';
import {
  eligibleCurrency,
  marketOptions,
  pricePolicy,
  type Market,
} from './sales-market';
import { priceBooks, restricted, units } from './market-prices';

// Read through the caller's transaction only. Never publish an overlay, start a
// translation or prime public caches as a consequence of a preview.
export async function activation(
  db: Prisma.TransactionClient,
  m: Market,
  previousCategories: string[],
) {
  const options = marketOptions(m);
  const issues: { blocking: boolean; reason: string; href: string }[] = [];
  const inputs: unknown[] = [
    m.id,
    m.salesRevision,
    options,
    m.policyRevision,
    m.policyApproval,
    pricePolicy(m),
    m.minOrderAmount,
    m.requiresPostalCode,
    m.shippingZones.slice().sort((a, b) => a.id.localeCompare(b.id)),
  ];
  const settings = '/admin/settings',
    translations = '/admin/translations',
    products = '/admin/products';
  const flag = (reason: string, href: string, blocking = true) =>
    issues.push({ reason, href, blocking });
  // Legacy category restrictions can be slugs or names. New exclusions must
  // resolve to actual IDs, even when the rest of the sale set looks ready.
  const excluded = options.restrictedProducts;
  const added = options.restrictedCategories.filter(
    id => !previousCategories.includes(id),
  );
  if (excluded.length) {
    const known = new Set(
      (
        await db.product.findMany({
          where: { id: { in: excluded } },
          select: { id: true },
        })
      ).map(p => p.id),
    );
    for (const id of excluded)
      if (!known.has(id))
        flag(`${id} · 商品不存在 / Unknown product`, products);
  }
  if (added.length) {
    const known = new Set(
      (
        await db.category.findMany({
          where: { id: { in: added } },
          select: { id: true },
        })
      ).map(c => c.id),
    );
    for (const id of added)
      if (!known.has(id))
        flag(`${id} · 分类不存在 / Unknown category`, products);
  }
  if (!pricePolicy(m))
    flag('费用与税费 / Fees and taxes', settings + '#market-fees');
  if (m.requiresNationalId) flag('证件 / National ID', settings);
  const item = { sku: true, price: true, comparePrice: true } as const;
  const copy = productCopy(true);
  const rows = await db.product.findMany({
    where: forSale(m.countryCode),
    orderBy: { id: 'asc' },
    select: {
      ...copy,
      ...item,
      currency: true,
      categoryId: true,
      category: { select: { ...categoryCopy, slug: true } },
      variants: {
        ...copy.variants,
        select: { ...copy.variants.select, ...item },
      },
      _count: { select: { variants: true } },
    },
  });
  const sale = rows.filter(p => !restricted(m, p));
  const prices: string[] = [];
  for (const currency of options.currencies) {
    if (!eligibleCurrency(m, currency)) {
      flag(
        `${currency} · 交易币种或配送 / Currency or delivery`,
        settings + '#market-shipping',
      );
      continue;
    }
    const { books } = await priceBooks(db, m, currency, sale);
    for (const p of sale) {
      const book = books.get(p.id)!;
      if (p._count.variants && !p.variants.length)
        flag(`${p.id} · 无可用规格 / No active SKU`, products);
      for (const { unit, item } of units(p).slice(p._count.variants ? 1 : 0)) {
        const q = book[unit];
        inputs.push([unit, q]);
        if (!q.sellable)
          flag(`${p.id} · ${item.sku} · ${currency} · ${q.reason}`, products);
        else prices.push(`${item.sku} · ${currency} ${q.amount}`);
      }
    }
  }
  const languages = await serviceLanguages(db);
  const records = await db.serviceRelease.findMany({
    where: {
      scope: 'store',
      locale: { in: [...options.languages, 'en-US', 'zh-CN'] },
    },
    orderBy: [{ locale: 'asc' }, { slug: 'asc' }],
  });
  const { blockers } = servicePublication(
    [],
    undefined,
    records,
    'store',
    languages,
  );
  inputs.push(
    records.map(r => [
      r.locale,
      r.slug,
      r.publishedVersion,
      r.approvedRevision,
    ]),
  );
  const summaries = [];
  for (const locale of options.languages) {
    const target = languages.find(e => e.code === locale);
    if (!target || target.state !== 'published')
      flag(`${locale} · 未开放 / Unpublished`, settings);
    for (const reason of blockers.filter(b => b.startsWith(locale + ' / ')))
      flag(reason, '/admin/footer-config');
    if (isLocale(locale) || !target) continue;
    const head = await db.languagePackHead.findUnique({
      where: { locale },
      include: { pack: true },
    });
    const pack =
      head?.pack.locale === locale
        ? validatePack(await basePack(), head.pack.content)
        : null;
    inputs.push([target, head?.packId, head?.revision]);
    if (!pack || pack.errors.length)
      flag(
        `${locale} · 语言包 / Pack ${pack?.errors.slice(0, 3).join(', ') ?? ''}`,
        settings,
      );
    else if (pack.missing.length)
      flag(
        `${locale} · ${pack.missing.length} 处回退 / Pack fallback`,
        settings,
        false,
      );
    const entries = sale.flatMap(p =>
      describeFields(
        { kind: 'product', id: p.id, editor: products },
        collectFields('product', [p]),
        locale,
        target.source,
      ),
    );
    await loadCatalogCopy(db, locale, entries);
    const fields = [
      ...entries,
      ...(await noticeFields(db, target)),
      ...(await promptFields(db, locale, target.source)),
      ...(await merchFields(db, locale, target.source)),
      ...(await marketingFields(db, target)).fields,
      ...(await serviceFields(db, target)).filter(
        f => !f.resource.startsWith('policy:'),
      ),
    ];
    const report = coverage(fields.filter(f => !isModelCode(f)));
    const examples: string[] = [];
    for (const f of report.rows.sort((a, b) =>
      (a.resource + '/' + a.field).localeCompare(b.resource + '/' + b.field),
    )) {
      inputs.push([
        locale,
        f.resource,
        f.field,
        f.sourceVersion,
        f.translatedFrom,
        f.published,
        f.text,
      ]);
      if (f.status !== 'published')
        flag(
          `${locale} · ${f.resource} / ${f.field} · ${f.status}`,
          translations,
          requiredIdentity(f),
        );
      else if (f.resource.startsWith('product:') && f.field === 'name')
        examples.push(f.text);
    }
    summaries.push({
      locale,
      translated: report.complete,
      total: report.total,
      covered: pack?.covered ?? 0,
      keys: pack?.total ?? 0,
      examples,
    });
  }
  const preview = {
    country: m.countryCode,
    options,
    prices,
    summaries,
    issues,
    ready: !issues.some(i => i.blocking),
  };
  return { ...preview, digest: version([inputs, preview]) };
}
export type Activation = Awaited<ReturnType<typeof activation>>;
