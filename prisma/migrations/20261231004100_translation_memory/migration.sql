CREATE TABLE "translation_terms" (
  "id" SERIAL PRIMARY KEY,
  "locale" TEXT NOT NULL,
  "term" TEXT NOT NULL,
  "target" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "revision" INTEGER NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX "translation_terms_locale_term_key" ON "translation_terms"("locale", "term");
ALTER TABLE "translation_work" ADD COLUMN "preparationKey" TEXT;
ALTER TABLE "translation_tasks" ADD COLUMN "matchReason" TEXT, ADD COLUMN "decisionId" INTEGER;
ALTER TABLE "translation_decisions" ADD COLUMN "memoryKey" TEXT;
CREATE INDEX "translation_decisions_memoryKey_id_idx" ON "translation_decisions"("memoryKey", "id");
