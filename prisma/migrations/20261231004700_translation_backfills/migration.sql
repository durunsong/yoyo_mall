-- CreateTable
CREATE TABLE "translation_backfills" (
    "id" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "after" TEXT,
    "totals" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "translation_backfills_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "translation_backfills_paused_phase_updatedAt_idx" ON "translation_backfills"("paused", "phase", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "translation_backfills_operator_locale_kind_key" ON "translation_backfills"("operator", "locale", "kind");
