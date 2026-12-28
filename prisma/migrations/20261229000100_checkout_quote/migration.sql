ALTER TABLE "market_configs" ADD COLUMN "dutyThreshold" DECIMAL(10,2),
    ADD COLUMN "insuranceRate" DECIMAL(5,4), ADD COLUMN "quoteTtlSeconds" INTEGER;
CREATE TABLE "checkout_quotes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "checkout_quotes_userId_key" ON "checkout_quotes"("userId");
