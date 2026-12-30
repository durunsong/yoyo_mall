import 'server-only';
import { prisma } from '@/lib/prisma';

// The original catalog predates the cross-border fields and the variant-image migration.
// Only these optional fields may be absent. Never relax price, publication or stock reads.
async function readFields() {
  const rows = await prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name IN ('products', 'product_variants', 'system_settings', 'catalog_translations', 'search_prompt_configs')`;
  const columns = new Set(rows.map(row => `${row.table_name}.${row.column_name}`));
  const product = (name: string) => columns.has(`products.${name}`);
  const setting = (name: string) => columns.has(`system_settings.${name}`);
  return {
    searchPrompts: columns.has('search_prompt_configs.config'),
    catalogTranslations: columns.has('catalog_translations.sourceVersion'),
    product: {
      id: true, name: true, slug: true, description: true, shortDesc: true, sku: true,
      price: true, comparePrice: true, currency: true, weight: true, dimensions: true,
      categoryId: true, status: true, isDigital: true, trackInventory: true, allowOutOfStock: true,
      metaTitle: true, metaDesc: true, tags: true, createdAt: true, updatedAt: true,
      hsCode: product('hsCode'), originCountry: product('originCountry'), materials: product('materials'),
      netWeight: product('netWeight'), volumetricWeight: product('volumetricWeight'),
      packageDimensions: product('packageDimensions'), compliance: product('compliance'),
    },
    variant: {
      id: true, productId: true, name: true, sku: true, price: true, comparePrice: true,
      weight: true, isActive: true, sortOrder: true, createdAt: true, updatedAt: true,
      imageId: columns.has('product_variants.imageId'),
    },
    settings: {
      siteName: true, siteDescription: true, siteUrl: true, contactEmail: true, contactPhone: true,
      languageDirectory: setting('languageDirectory'), defaultLanguage: true, defaultCurrency: true, stripeEnabled: true, productDetailConfig: true,
      defaultCountry: setting('defaultCountry'), supportedCountries: setting('supportedCountries'),
      supportedCurrencies: setting('supportedCurrencies'), autoCurrencySwitch: setting('autoCurrencySwitch'),
      autoLanguageSwitch: setting('autoLanguageSwitch'), defaultMeasurement: setting('defaultMeasurement'),
      customsRequireNationalId: setting('customsRequireNationalId'), dutyPrepaid: setting('dutyPrepaid'),
      allowPreorder: setting('allowPreorder'), preferredLogistics: setting('preferredLogistics'),
      returnPolicyDays: setting('returnPolicyDays'), defaultWarehouseCountry: setting('defaultWarehouseCountry'),
      allowedPaymentCountries: setting('allowedPaymentCountries'),
    },
  } as const;
}

// Share only schema metadata, never customer data. Recheck after an additive rollout.
let cached: { expires: number; fields: ReturnType<typeof readFields> } | undefined;
export function storefrontFields() {
  if (!cached || cached.expires <= Date.now()) {
    const fields = readFields().catch(error => {
      if (cached?.fields === fields) cached = undefined;
      throw error;
    });
    cached = { fields, expires: Date.now() + 60_000 };
  }
  return cached.fields;
}
