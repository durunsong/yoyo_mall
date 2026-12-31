-- CreateTable
CREATE TABLE "translation_refreshes" (
    "id" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "resources" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "flushedAt" TIMESTAMP(3),

    CONSTRAINT "translation_refreshes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "translation_refreshes_flushedAt_createdAt_idx" ON "translation_refreshes"("flushedAt", "createdAt");
