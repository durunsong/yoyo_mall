CREATE TABLE "market_prices" (
    "marketId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "price" DECIMAL(10,2),
    "comparePrice" DECIMAL(10,2),
    "enabled" BOOLEAN NOT NULL,
    "revision" INTEGER NOT NULL,
    "operator" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "market_prices_pkey" PRIMARY KEY ("marketId", "currency", "unit"),
    CHECK ("price" > 0),
    CHECK ("comparePrice" IS NULL OR ("price" IS NOT NULL AND "comparePrice" > "price")),
    CHECK ("revision" > 0)
);
