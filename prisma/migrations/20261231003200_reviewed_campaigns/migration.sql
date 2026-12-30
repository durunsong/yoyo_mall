ALTER TABLE "newsletter_campaigns" ADD COLUMN "release" JSONB, ADD COLUMN "reviewedBy" TEXT, ADD COLUMN "reviewedAt" TIMESTAMP(3);
CREATE TABLE "campaign_deliveries" (
  "id" TEXT PRIMARY KEY,
  "campaignId" TEXT NOT NULL REFERENCES "newsletter_campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "customerId" TEXT NOT NULL,
  "subscriberId" TEXT NOT NULL,
  "addressKey" TEXT NOT NULL,
  "dispatchKey" TEXT UNIQUE,
  "locale" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'READY',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  UNIQUE ("campaignId","addressKey")
);
