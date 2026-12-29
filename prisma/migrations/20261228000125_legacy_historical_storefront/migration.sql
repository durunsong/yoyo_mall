-- Historical mall databases already contain orders, products, shipments and settings.
-- The later storefront baseline refuses to invent that history, so this step only
-- adds missing structures and leaves business rows, fees and market policy empty.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $legacy$
BEGIN
    IF to_regtype('"NotificationType"') IS NULL THEN
        CREATE TYPE "NotificationType" AS ENUM ('ORDER', 'SYSTEM', 'PROMOTION', 'WISHLIST', 'CART', 'PRODUCT', 'ACCOUNT', 'SHIPPING', 'PAYMENT', 'REVIEW', 'CUSTOM');
    END IF;
    IF to_regtype('"NotificationCategory"') IS NULL THEN
        CREATE TYPE "NotificationCategory" AS ENUM ('ORDER_PLACED', 'ORDER_CONFIRMED', 'ORDER_PROCESSING', 'ORDER_SHIPPED', 'ORDER_DELIVERED', 'ORDER_CANCELLED', 'ORDER_REFUNDED', 'PAYMENT_SUCCESS', 'PAYMENT_FAILED', 'SHIPPING_UPDATE', 'PRODUCT_RESTOCKED', 'PRODUCT_PRICE_DROP', 'CART_ABANDONMENT', 'WISHLIST_PRICE_DROP', 'WISHLIST_RESTOCKED', 'ACCOUNT_WELCOME', 'ACCOUNT_SECURITY', 'PROMOTION_START', 'PROMOTION_ENDING', 'REVIEW_REMINDER', 'CUSTOM_MESSAGE');
    END IF;
    IF to_regclass('public.user_notifications') IS NULL THEN
        CREATE TABLE "user_notifications" (
            "id" TEXT NOT NULL,
            "userId" TEXT NOT NULL,
            "type" "NotificationType" NOT NULL,
            "category" "NotificationCategory" NOT NULL,
            "title" TEXT NOT NULL,
            "message" TEXT NOT NULL,
            "link" TEXT,
            "read" BOOLEAN NOT NULL DEFAULT false,
            "readAt" TIMESTAMP(3),
            "readOnClick" BOOLEAN NOT NULL DEFAULT true,
            "metadata" JSONB,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL,
            CONSTRAINT "user_notifications_pkey" PRIMARY KEY ("id")
        );
        CREATE INDEX "user_notifications_userId_idx" ON "user_notifications"("userId");
        CREATE INDEX "user_notifications_read_idx" ON "user_notifications"("read");
        CREATE INDEX "user_notifications_type_idx" ON "user_notifications"("type");
        CREATE INDEX "user_notifications_category_idx" ON "user_notifications"("category");
        CREATE INDEX "user_notifications_createdAt_idx" ON "user_notifications"("createdAt");
        ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF to_regtype('"MeasurementSystem"') IS NOT NULL THEN
        RETURN;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM "orders")
        AND NOT EXISTS (SELECT 1 FROM "products")
        AND NOT EXISTS (SELECT 1 FROM "shipments")
        AND NOT EXISTS (SELECT 1 FROM "system_settings") THEN
        RETURN;
    END IF;

    LOCK TABLE "orders", "products", "shipments", "system_settings" IN ACCESS EXCLUSIVE MODE;

    CREATE TYPE "MeasurementSystem" AS ENUM ('METRIC', 'IMPERIAL');

    ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "declaredValue" DECIMAL(10,2),
        ADD COLUMN IF NOT EXISTS "dutyAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "importTaxAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "insuranceAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "marketId" TEXT,
        ADD COLUMN IF NOT EXISTS "shippingZoneId" TEXT;

    ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "compliance" JSONB,
        ADD COLUMN IF NOT EXISTS "hsCode" TEXT,
        ADD COLUMN IF NOT EXISTS "materials" TEXT[] DEFAULT ARRAY[]::TEXT[],
        ADD COLUMN IF NOT EXISTS "netWeight" DECIMAL(8,2),
        ADD COLUMN IF NOT EXISTS "originCountry" TEXT,
        ADD COLUMN IF NOT EXISTS "packageDimensions" TEXT,
        ADD COLUMN IF NOT EXISTS "volumetricWeight" DECIMAL(8,2);

    ALTER TABLE "shipments" ADD COLUMN IF NOT EXISTS "customsDocuments" JSONB,
        ADD COLUMN IF NOT EXISTS "deliveryCountry" TEXT,
        ADD COLUMN IF NOT EXISTS "incoterm" TEXT,
        ADD COLUMN IF NOT EXISTS "insured" BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "pickupCountry" TEXT;

    ALTER TABLE "system_settings" ADD COLUMN IF NOT EXISTS "allowPreorder" BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "allowedPaymentCountries" TEXT[] DEFAULT ARRAY[]::TEXT[],
        ADD COLUMN IF NOT EXISTS "autoCurrencySwitch" BOOLEAN NOT NULL DEFAULT true,
        ADD COLUMN IF NOT EXISTS "autoLanguageSwitch" BOOLEAN NOT NULL DEFAULT true,
        ADD COLUMN IF NOT EXISTS "customsRequireNationalId" BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "defaultCountry" TEXT NOT NULL DEFAULT 'CN',
        ADD COLUMN IF NOT EXISTS "defaultMeasurement" "MeasurementSystem" NOT NULL DEFAULT 'METRIC',
        ADD COLUMN IF NOT EXISTS "defaultWarehouseCountry" TEXT,
        ADD COLUMN IF NOT EXISTS "dutyPrepaid" BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "preferredLogistics" JSONB,
        ADD COLUMN IF NOT EXISTS "returnPolicyDays" INTEGER DEFAULT 30,
        ADD COLUMN IF NOT EXISTS "supportedCountries" TEXT[] DEFAULT ARRAY['CN', 'US', 'DE', 'AU']::TEXT[],
        ADD COLUMN IF NOT EXISTS "supportedCurrencies" TEXT[] DEFAULT ARRAY['CNY', 'USD', 'EUR']::TEXT[];

    CREATE TABLE IF NOT EXISTS "currency_rates" (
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
    CREATE TABLE IF NOT EXISTS "market_configs" (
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
    CREATE TABLE IF NOT EXISTS "shipping_zones" (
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
    CREATE TABLE IF NOT EXISTS "home_configs" (
        "id" TEXT NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "modules" JSONB NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "home_configs_pkey" PRIMARY KEY ("id")
    );
    CREATE TABLE IF NOT EXISTS "home_banners" (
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
    CREATE TABLE IF NOT EXISTS "footer_sections" (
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
    CREATE TABLE IF NOT EXISTS "footer_links" (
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
    CREATE TABLE IF NOT EXISTS "footer_contacts" (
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
    CREATE TABLE IF NOT EXISTS "footer_socials" (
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

    CREATE UNIQUE INDEX IF NOT EXISTS "currency_rates_baseCurrency_targetCurrency_key" ON "currency_rates"("baseCurrency", "targetCurrency");
    CREATE UNIQUE INDEX IF NOT EXISTS "market_configs_countryCode_key" ON "market_configs"("countryCode");
    CREATE UNIQUE INDEX IF NOT EXISTS "shipping_zones_code_key" ON "shipping_zones"("code");
    CREATE UNIQUE INDEX IF NOT EXISTS "footer_sections_key_key" ON "footer_sections"("key");

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shipping_zones_marketId_fkey') THEN
        ALTER TABLE "shipping_zones" ADD CONSTRAINT "shipping_zones_marketId_fkey" FOREIGN KEY ("marketId") REFERENCES "market_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_marketId_fkey') THEN
        ALTER TABLE "orders" ADD CONSTRAINT "orders_marketId_fkey" FOREIGN KEY ("marketId") REFERENCES "market_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_shippingZoneId_fkey') THEN
        ALTER TABLE "orders" ADD CONSTRAINT "orders_shippingZoneId_fkey" FOREIGN KEY ("shippingZoneId") REFERENCES "shipping_zones"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'footer_links_sectionId_fkey') THEN
        ALTER TABLE "footer_links" ADD CONSTRAINT "footer_links_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "footer_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END
$legacy$;
COMMIT;
