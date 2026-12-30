-- Existing markets retain their single currency and current delivery requirements.
ALTER TABLE "market_configs"
  ADD COLUMN "salesEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "tradeCurrency" TEXT,
  ADD COLUMN "allowedCurrencies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "restrictedProducts" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "salesRevision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "salesDraft" JSONB;
CREATE TABLE "market_changes" (
  "id" TEXT PRIMARY KEY,
  "marketId" TEXT,
  "operator" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "details" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "market_changes_marketId_createdAt_idx" ON "market_changes"("marketId", "createdAt");
