CREATE TABLE "translation_services" (
  "locale" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY ("locale", "scope")
);
ALTER TABLE "translation_tasks" ADD COLUMN "provider" TEXT, ADD COLUMN "usageUnits" INTEGER, ADD COLUMN "receipt" TEXT;
