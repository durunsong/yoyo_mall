CREATE TABLE "campaign_copy" (
  "resource" TEXT NOT NULL PRIMARY KEY,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "translations" JSONB NOT NULL
);
