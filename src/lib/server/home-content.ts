import { canonicalStoreLink, catalogPath, localLink } from '@/lib/i18n/locale';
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
  // Banners can store a slug or an ID. Resolve slugs in one batch before
  // applying the same market/stock checks as curated shelves.
  function bannerTarget(href: string) {
    const [path, query] = href.split('#')[0].split('?');
    if (path === '/products') {
      const id = new URLSearchParams(query).get('category');
      if (id) return { kind: 'category', id } as const;
    }
    const category = /^\/categories\/([\w-]+)$/.exec(path);
    return category
      ? ({ kind: 'category', id: category[1] } as const)
      : destination(path);
  }
  const links = banners.map(b => {
    const href = canonicalStoreLink(b.linkUrl ?? '');
    return { b, href, target: bannerTarget(href) };
  });
  const targets = [
    ...links.map(link => link.target),
    ...plan.blocks.map(b =>
      'linkUrl' in b.config ? destination(b.config.linkUrl) : undefined,
    ),
  ].filter(t => t !== undefined);
  const segments = targets.flatMap(t => (t.kind === 'product' ? [t.id] : []));
  const paths = segments.length
    ? await prisma.catalogPath.findMany({
        where: { kind: 'products', segment: { in: segments } },
        select: { segment: true, resource: true },
      })
    : [];
  const productIds = new Map(paths.map(p => [p.segment, p.resource]));
  const ids = [
    ...new Set([
      ...plan.sections.flatMap(s => s.productIds),
      ...targets.flatMap(t =>
        t.kind === 'product' ? [productIds.get(t.id) ?? t.id] : [],
      ),
    ]),
  ];
  const [top, linked, selected, available] = await Promise.all([
    plan.categories ? getTopCategories(plan.categoryOptions.limit, view) : [],
    targets.some(t => t.kind === 'category') ? getActiveCategories(view) : [],
    ids.length ? getHomepageProducts(ids.length, ids, view) : [],
    getHomepageProducts(10, undefined, view),
  ]);
  const products = new Map(selected.map(p => [p.id, p]));
  const productFor = (key: string) => products.get(productIds.get(key) ?? key);
  const categories = top.filter(c => c.productCount > 0);
  const byCategory = new Map(
    linked
      .filter(c => c.productCount > 0)
      .flatMap(c => [[c.id, c] as const, [c.slug, c] as const]),
  );
  function visible(target: ReturnType<typeof destination>) {
    if (!target) return false;
    if (target.kind === 'product') return !!productFor(target.id);
    if (target.kind === 'category') return byCategory.has(target.id);
    return available.length > 0;
  }
  // Resolve stored IDs only after checking visibility; never mutate a release snapshot.
  function publicHref(href: string, target: ReturnType<typeof destination>) {
    if (target?.kind === 'product')
      return (
        catalogPath(locale, 'products', productFor(target.id)) +
        href.slice(href.split(/[?#]/)[0].length)
      );
    if (target?.kind === 'category')
      return catalogPath(locale, 'categories', byCategory.get(target.id));
    return localLink(locale, href);
  }
  const heroes = links.flatMap(({ b, href, target }) => {
    if (!target && /^\/(products|categories)\//.test(href)) return [];
    if (target && !visible(target)) return [];
    return [
      {
        image: b.imageUrl,
        title: b.altText?.trim(),
        buttonText: b.buttonText,
        href:
          target?.kind === 'product'
            ? publicHref(href, target)
            : href
              ? localLink(locale, href)
              : undefined,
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
    const target = destination(b.config.linkUrl);
    return visible(target)
      ? [
          {
            ...b,
            config: {
              ...b.config,
              linkUrl: publicHref(b.config.linkUrl, target),
            },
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
