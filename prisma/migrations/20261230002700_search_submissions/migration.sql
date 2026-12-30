ALTER TABLE "shopping_visits" ADD COLUMN "searchConsent" BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE "search_submissions" (
  "key" TEXT PRIMARY KEY,
  "visitId" TEXT NOT NULL REFERENCES "shopping_visits"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "term" TEXT NOT NULL,
  "market" TEXT NOT NULL,
  "locale" TEXT NOT NULL,
  "hits" INTEGER NOT NULL,
  "shown" TEXT[],
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "search_submissions_at_idx" ON "search_submissions"("at");
CREATE INDEX "search_submissions_visitId_idx" ON "search_submissions"("visitId");
CREATE TABLE "search_clicks" (
  "key" TEXT PRIMARY KEY,
  "submission" TEXT NOT NULL REFERENCES "search_submissions"("key") ON DELETE CASCADE ON UPDATE CASCADE,
  "productId" TEXT NOT NULL,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "search_clicks_submission_idx" ON "search_clicks"("submission");
