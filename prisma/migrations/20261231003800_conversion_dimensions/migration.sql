ALTER TABLE "shopping_events" ADD COLUMN "locale" TEXT, ADD COLUMN "campaign" TEXT, ADD COLUMN "products" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "search_submissions" ADD COLUMN "device" TEXT, ADD COLUMN "campaign" TEXT, ADD COLUMN "currency" TEXT;
