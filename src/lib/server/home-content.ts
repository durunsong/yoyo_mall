import 'server-only';
import { destination } from '@/lib/home-feature';
import { campaignLanguages } from './campaign';
import { getHomepageProducts } from './products';
import { getTopCategories, getActiveCategories } from './categories';
import { activeHomeBanners, homePlan, shelves } from './storefront-home';

// Apply the same market and stock checks to links as to manually curated shelves.
export async function homeContent(raw: unknown) {
  const { locale, fallback } = await campaignLanguages();
  const plan = homePlan(raw, locale, fallback);
  const banners = plan.banner ? await activeHomeBanners() : [];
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
    plan.categories ? getTopCategories(plan.categoryOptions.limit) : [],
    targets.some(t => t.kind === 'category') ? getActiveCategories() : [],
    ids.length ? getHomepageProducts(ids.length, ids) : [],
    getHomepageProducts(10),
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
  const heroes = banners.flatMap(b => {
    if (b.linkUrl?.startsWith('/products') && !visible(b.linkUrl)) return [];
    return [
      {
        image: b.imageUrl,
        title: b.altText?.trim(),
        buttonText: b.buttonText,
        href: b.linkUrl ?? undefined,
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
    return visible(b.config.linkUrl) ? [b] : [];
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
