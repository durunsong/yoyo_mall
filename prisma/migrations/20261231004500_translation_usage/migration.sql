-- CreateTable
CREATE TABLE "translation_budgets" (
    "id" TEXT NOT NULL,
    "daily" INTEGER NOT NULL,
    "monthly" INTEGER NOT NULL,
    "concurrency" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "translation_budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "translation_usage" (
    "id" TEXT NOT NULL,
    "batch" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "lane" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "reserved" INTEGER NOT NULL,
    "actual" INTEGER,
    "state" TEXT NOT NULL,
    "period" TIMESTAMP(3) NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "translation_usage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "translation_usage_period_state_idx" ON "translation_usage"("period", "state");

-- CreateIndex
CREATE INDEX "translation_usage_batch_key_idx" ON "translation_usage"("batch", "key");
