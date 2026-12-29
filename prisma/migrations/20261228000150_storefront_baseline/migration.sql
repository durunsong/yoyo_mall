-- Older migrations omitted the storefront model already used by main.
-- Do not infer historical fees, discard retired tables, or repair partial setups silently.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $baseline$
BEGIN
    IF to_regtype('"MeasurementSystem"') IS NOT NULL THEN
        -- A schema provisioned from the model must already expose the full baseline.
        IF enum_range(NULL::"MeasurementSystem")::text <> '{METRIC,IMPERIAL}' THEN
            RAISE EXCEPTION 'Unexpected MeasurementSystem values; review schema drift';
        END IF;
        PERFORM "declaredValue", "dutyAmount", "importTaxAmount", "insuranceAmount", "marketId",
            "shippingZoneId" FROM "orders" LIMIT 0;
        PERFORM "compliance", "hsCode", "materials", "netWeight", "originCountry",
            "packageDimensions", "volumetricWeight" FROM "products" LIMIT 0;
        PERFORM "customsDocuments", "deliveryCountry", "incoterm", "insured", "pickupCountry" FROM
            "shipments" LIMIT 0;
        PERFORM "allowPreorder", "allowedPaymentCountries", "autoCurrencySwitch",
            "autoLanguageSwitch", "customsRequireNationalId", "defaultCountry",
            "defaultMeasurement", "defaultWarehouseCountry", "dutyPrepaid", "preferredLogistics",
            "returnPolicyDays", "supportedCountries", "supportedCurrencies" FROM "system_settings"
            LIMIT 0;
        PERFORM "id", "baseCurrency", "targetCurrency", "rate", "source", "fetchedAt", "createdAt",
            "updatedAt" FROM "currency_rates" LIMIT 0;
        PERFORM "id", "countryCode", "countryName", "currency", "languages", "measurementSystem",
            "taxRate", "dutyRate", "minOrderAmount", "restrictedCategories", "requiresNationalId",
            "requiresPostalCode", "logisticsPartners", "notes", "createdAt", "updatedAt" FROM
            "market_configs" LIMIT 0;
        PERFORM "id", "code", "name", "description", "marketId", "carrierCodes", "deliveryMinDays",
            "deliveryMaxDays", "baseFee", "perKgFee", "freeShippingThreshold", "fuelSurcharge",
            "maxWeight", "enabled", "createdAt", "updatedAt" FROM "shipping_zones" LIMIT 0;
        PERFORM "id", "isActive", "modules", "createdAt", "updatedAt" FROM "home_configs" LIMIT 0;
        PERFORM "id", "imageUrl", "linkUrl", "altText", "sortOrder", "isActive", "createdAt",
            "updatedAt" FROM "home_banners" LIMIT 0;
        PERFORM "id", "key", "title", "titleEn", "titleZh", "sortOrder", "isActive", "createdAt",
            "updatedAt" FROM "footer_sections" LIMIT 0;
        PERFORM "id", "sectionId", "name", "nameEn", "nameZh", "href", "sortOrder", "isActive",
            "openInNew", "createdAt", "updatedAt" FROM "footer_links" LIMIT 0;
        PERFORM "id", "type", "label", "labelEn", "labelZh", "value", "icon", "sortOrder",
            "isActive", "createdAt", "updatedAt" FROM "footer_contacts" LIMIT 0;
        PERFORM "id", "name", "icon", "href", "color", "sortOrder", "isActive", "createdAt",
            "updatedAt" FROM "footer_socials" LIMIT 0;
        RETURN;
    END IF;

    -- Never invent historical amounts, catalog attributes or store policies.
    -- Hold the same locks needed by ALTER until the transaction commits.
    LOCK TABLE "orders", "products", "shipments", "system_settings" IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM "orders") OR EXISTS (SELECT 1 FROM "products")
        OR EXISTS (SELECT 1 FROM "shipments") OR EXISTS (SELECT 1 FROM "system_settings") THEN
        RAISE EXCEPTION 'Missing storefront baseline with historical data; reconcile before upgrading';
    END IF;

    CREATE TYPE "MeasurementSystem" AS ENUM ('METRIC', 'IMPERIAL');

    ALTER TABLE "orders" ADD COLUMN "declaredValue" DECIMAL(10,2),
    ADD COLUMN "dutyAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN "importTaxAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN "insuranceAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN "marketId" TEXT,
    ADD COLUMN "shippingZoneId" TEXT;

    ALTER TABLE "products" ADD COLUMN "compliance" JSONB,
    ADD COLUMN "hsCode" TEXT,
    ADD COLUMN "materials" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "netWeight" DECIMAL(8,2),
    ADD COLUMN "originCountry" TEXT,
    ADD COLUMN "packageDimensions" TEXT,
    ADD COLUMN "volumetricWeight" DECIMAL(8,2);

    ALTER TABLE "shipments" ADD COLUMN "customsDocuments" JSONB,
    ADD COLUMN "deliveryCountry" TEXT,
    ADD COLUMN "incoterm" TEXT,
    ADD COLUMN "insured" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "pickupCountry" TEXT;

    ALTER TABLE "system_settings" ADD COLUMN "allowPreorder" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "allowedPaymentCountries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "autoCurrencySwitch" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "autoLanguageSwitch" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "customsRequireNationalId" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "defaultCountry" TEXT NOT NULL DEFAULT 'CN',
    ADD COLUMN "defaultMeasurement" "MeasurementSystem" NOT NULL DEFAULT 'METRIC',
    ADD COLUMN "defaultWarehouseCountry" TEXT,
    ADD COLUMN "dutyPrepaid" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "preferredLogistics" JSONB,
    ADD COLUMN "returnPolicyDays" INTEGER DEFAULT 30,
    ADD COLUMN "supportedCountries" TEXT[] DEFAULT ARRAY['CN', 'US', 'DE', 'AU']::TEXT[],
    ADD COLUMN "supportedCurrencies" TEXT[] DEFAULT ARRAY['CNY', 'USD', 'EUR']::TEXT[];

    CREATE TABLE "currency_rates" (
        "id" TEXT NOT NULL,
        "baseCurrency" TEXT NOT NULL,
        "targetCurrency" TEXT NOT NULL,
        "rate" DECIMAL(12,6) NOT NULL,
        "source" TEXT,
        "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "currency_rates_pkey" PRIMARY KEY ("id")
    );

    CREATE TABLE "market_configs" (
        "id" TEXT NOT NULL,
        "countryCode" TEXT NOT NULL,
        "countryName" TEXT NOT NULL,
        "currency" TEXT NOT NULL DEFAULT 'USD',
        "languages" TEXT[] DEFAULT ARRAY['en-US']::TEXT[],
        "measurementSystem" "MeasurementSystem" NOT NULL DEFAULT 'METRIC',
        "taxRate" DECIMAL(5,4),
        "dutyRate" DECIMAL(5,4),
        "minOrderAmount" DECIMAL(10,2),
        "restrictedCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
        "requiresNationalId" BOOLEAN NOT NULL DEFAULT false,
        "requiresPostalCode" BOOLEAN NOT NULL DEFAULT true,
        "logisticsPartners" TEXT[] DEFAULT ARRAY[]::TEXT[],
        "notes" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "market_configs_pkey" PRIMARY KEY ("id")
    );

    CREATE TABLE "shipping_zones" (
        "id" TEXT NOT NULL,
        "code" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "description" TEXT,
        "marketId" TEXT,
        "carrierCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
        "deliveryMinDays" INTEGER,
        "deliveryMaxDays" INTEGER,
        "baseFee" DECIMAL(10,2),
        "perKgFee" DECIMAL(10,2),
        "freeShippingThreshold" DECIMAL(10,2),
        "fuelSurcharge" DECIMAL(10,2),
        "maxWeight" DECIMAL(10,2),
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "shipping_zones_pkey" PRIMARY KEY ("id")
    );

    CREATE TABLE "home_configs" (
        "id" TEXT NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "modules" JSONB NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "home_configs_pkey" PRIMARY KEY ("id")
    );

    CREATE TABLE "home_banners" (
        "id" TEXT NOT NULL,
        "imageUrl" TEXT NOT NULL,
        "linkUrl" TEXT,
        "altText" TEXT,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "home_banners_pkey" PRIMARY KEY ("id")
    );

    CREATE TABLE "footer_sections" (
        "id" TEXT NOT NULL,
        "key" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "titleEn" TEXT,
        "titleZh" TEXT,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "footer_sections_pkey" PRIMARY KEY ("id")
    );

    CREATE TABLE "footer_links" (
        "id" TEXT NOT NULL,
        "sectionId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "nameEn" TEXT,
        "nameZh" TEXT,
        "href" TEXT NOT NULL,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "openInNew" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "footer_links_pkey" PRIMARY KEY ("id")
    );

    CREATE TABLE "footer_contacts" (
        "id" TEXT NOT NULL,
        "type" TEXT NOT NULL,
        "label" TEXT NOT NULL,
        "labelEn" TEXT,
        "labelZh" TEXT,
        "value" TEXT NOT NULL,
        "icon" TEXT,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "footer_contacts_pkey" PRIMARY KEY ("id")
    );

    CREATE TABLE "footer_socials" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "icon" TEXT NOT NULL,
        "href" TEXT NOT NULL,
        "color" TEXT,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "footer_socials_pkey" PRIMARY KEY ("id")
    );

    CREATE UNIQUE INDEX "currency_rates_baseCurrency_targetCurrency_key" ON "currency_rates"("baseCurrency", "targetCurrency");

    CREATE UNIQUE INDEX "market_configs_countryCode_key" ON "market_configs"("countryCode");

    CREATE UNIQUE INDEX "shipping_zones_code_key" ON "shipping_zones"("code");

    CREATE UNIQUE INDEX "footer_sections_key_key" ON "footer_sections"("key");

    ALTER TABLE "shipping_zones" ADD CONSTRAINT "shipping_zones_marketId_fkey" FOREIGN KEY ("marketId") REFERENCES "market_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    ALTER TABLE "orders" ADD CONSTRAINT "orders_marketId_fkey" FOREIGN KEY ("marketId") REFERENCES "market_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    ALTER TABLE "orders" ADD CONSTRAINT "orders_shippingZoneId_fkey" FOREIGN KEY ("shippingZoneId") REFERENCES "shipping_zones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    ALTER TABLE "footer_links" ADD CONSTRAINT "footer_links_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "footer_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
END
$baseline$;
COMMIT;
