ALTER TABLE "market_configs" ADD COLUMN "policyDraft" JSONB,
 ADD COLUMN "policyEdit" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "policyRevision" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "policyApproval" TEXT;
ALTER TABLE "orders" ADD COLUMN "policySnapshot" JSONB;
