-- CreateTable
CREATE TABLE "shopping_visits" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shopping_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shopping_events" (
    "key" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "productId" TEXT,
    "variantId" TEXT,
    "attempt" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shopping_events_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "shopping_events_visitId_attempt_idx" ON "shopping_events"("visitId", "attempt");

-- CreateIndex
CREATE INDEX "shopping_events_at_idx" ON "shopping_events"("at");

-- AddForeignKey
ALTER TABLE "shopping_events" ADD CONSTRAINT "shopping_events_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "shopping_visits"("id") ON DELETE CASCADE ON UPDATE CASCADE;
