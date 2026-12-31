import { catalogPath, localLink } from '@/lib/i18n/locale';
import 'server-only';
import type { HomeRelease } from '@prisma/client';
import type { Locale } from '@/lib/i18n/locale';
import { frozenBanners, liveRelease } from './home-release-store';
import { catalogScope, type CatalogView } from './catalog-prices';
import { eligibleCurrency } from './sales-market';

import { destination } from '@/lib/home-feature';
import { prisma } from '@/lib/prisma';
import { reviewedMerch } from './merchandising';
import { campaignLanguages } from './campaign';
import { getHomepageProducts } from './products';
import { getTopCategories, getActiveCategories } from './categories';
import {
  activeHomeConfig,
  activeHomeBanners,
  homePlan,
  shelves,
} from './storefront-home';

export async function publishedHome() {
  const scope = await catalogScope();
  const country =
    scope?.market && eligibleCurrency(scope.market, scope.currency)
      ? scope.market.countryCode
      : 'store';
  const release = await liveRelease(country);
  return { config: release ?? (await activeHomeConfig()), release, scope };
}

// Apply the same market and stock checks to links as to manually curated shelves.
export async function homeContent(
  raw: unknown,
  options?: {
    scope: CatalogView['scope'];
    release?: HomeRelease;
    locale?: Locale;
    preview?: boolean;
  },
) {
  const { locale, fallback } = await campaignLanguages(options?.locale);
  const view = options && {
    scope: options.scope,
    language: { target: locale, fallback },
  };
  const release = options?.release;
  const overlay = await reviewedMerch(prisma, locale, {
    modules: raw,
    release,
    preview: options?.preview,
  });
  const prefix = release ? 'release:' + release.id + ':' : 'module:';
  const plan = homePlan(
    raw,
    locale,
    fallback,
    new Map(
      [...overlay].flatMap(([key, copy]) =>
        key.startsWith(prefix)
          ? [[key.slice(prefix.length), copy] as const]
          : [],
      ),
    ),
  );
  const banners = !plan.banner
    ? []
    : options?.release
      ? frozenBanners(options.release, locale, fallback).map(b => ({
          ...b,
          ...overlay.get(`hero:${options.release!.id}:${b.id}`),
        }))
      : await activeHomeBanners(locale);
  const targets = [
    ...banners.map(b => b.linkUrl),
    ...plan.blocks.map(b => ('linkUrl' in b.config ? b.config.linkUrl : null)),
  ].flatMap(href => (href ? (destination(href) ?? []) : []));
  const ids = [
    ...new Set([
      ...plan.sections.flatMap(s => s.productIds),
      ...targets.flatMap(t => (t.kind === 'product' ? [t.id] : [])),
    ]),
  ];
  const [top, linked, selected, available] = await Promise.all([
    plan.categories ? getTopCategories(plan.categoryOptions.limit, view) : [],
    targets.some(t => t.kind === 'category') ? getActiveCategories(view) : [],
    ids.length ? getHomepageProducts(ids.length, ids, view) : [],
    getHomepageProducts(10, undefined, view),
  ]);
  const products = new Set(selected.map(p => p.id));
  const categories = top.filter(c => c.productCount > 0);
  const categoryIds = new Set(
    linked.filter(c => c.productCount > 0).map(c => c.id),
  );
  function visible(href: string) {
    const target = destination(href);
    if (!target) return false;
    if (target.kind === 'product') return products.has(target.id);
    if (target.kind === 'category') return categoryIds.has(target.id);
    return available.length > 0;
  }
  // Resolve stored IDs only after checking visibility; never mutate a release snapshot.
  function publicHref(href: string) {
    const target = destination(href);
    if (target?.kind === 'product')
      return catalogPath(
        locale,
        'products',
        selected.find(p => p.id === target.id),
      );
    if (target?.kind === 'category')
      return catalogPath(
        locale,
        'categories',
        linked.find(c => c.id === target.id),
      );
    return localLink(locale, href);
  }
  const heroes = banners.flatMap(b => {
    if (b.linkUrl?.startsWith('/products') && !visible(b.linkUrl)) return [];
    return [
      {
        image: b.imageUrl,
        title: b.altText?.trim(),
        buttonText: b.buttonText,
        href: b.linkUrl ? publicHref(b.linkUrl) : undefined,
      },
    ];
  });
  const { sections, catalog } = shelves(plan, selected, available);
  const blocks = plan.blocks.flatMap<(typeof plan.blocks)[number]>(b => {
    if (b.type === 'banner') return [b];
    if (b.type === 'category-nav') return categories.length ? [b] : [];
    if (b.type === 'product-section') {
      const section = sections.find(s => s.moduleId === b.id);
      return section
        ? [
            {
              ...b,
              config: {
                ...b.config,
                productIds: section.products.map(p => p.id),
              },
            },
          ]
        : [];
    }
    return visible(b.config.linkUrl)
      ? [
          {
            ...b,
            config: { ...b.config, linkUrl: publicHref(b.config.linkUrl) },
          },
        ]
      : [];
  });
  return {
    blocks,
    sections,
    catalog,
    heroes,
    categories,
    categoryOptions: plan.categoryOptions,
    autoplaySeconds: plan.autoplaySeconds,
  };
}
