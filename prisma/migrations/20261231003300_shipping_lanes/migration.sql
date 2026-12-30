ALTER TABLE "shipping_zones"
  ADD COLUMN "feeCurrency" TEXT,
  ADD COLUMN "postalRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "restrictedCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "laneRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "orders" ADD COLUMN "laneSnapshot" JSONB;
