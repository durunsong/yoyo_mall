-- AlterTable
ALTER TABLE "translation_tasks" ADD COLUMN     "productId" TEXT,
ADD COLUMN     "triggerMode" TEXT NOT NULL DEFAULT 'start';

-- CreateTable
CREATE TABLE "product_copy_drafts" (
    "productId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "original" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortDesc" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_copy_drafts_pkey" PRIMARY KEY ("productId")
);

-- CreateTable
CREATE TABLE "translation_intents" (
    "id" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "retryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "failures" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "translation_intents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "translation_intents_completedAt_retryAt_idx" ON "translation_intents"("completedAt", "retryAt");

-- CreateIndex
CREATE INDEX "translation_intents_productId_locale_idx" ON "translation_intents"("productId", "locale");
