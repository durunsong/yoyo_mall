CREATE TABLE "catalog_transfers" (
    "operator" TEXT NOT NULL,
    "batch" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "productId" TEXT,
    "created" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "catalog_transfers_pkey" PRIMARY KEY ("operator", "batch", "key")
);
CREATE INDEX "catalog_transfers_productId_idx" ON "catalog_transfers"("productId");
