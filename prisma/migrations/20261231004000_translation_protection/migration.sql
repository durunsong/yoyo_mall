-- Existing drafts have no reliable provenance. Never infer that they were generated.
ALTER TABLE "translation_work"
  ADD COLUMN "locked" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE "translation_decisions" ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'legacy';
