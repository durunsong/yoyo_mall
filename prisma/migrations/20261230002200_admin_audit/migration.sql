CREATE TABLE "admin_audit" (
  "id" TEXT PRIMARY KEY,
  "operator" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "objectId" TEXT NOT NULL,
  "version" TEXT,
  "result" TEXT NOT NULL CHECK ("result" IN ('SUCCEEDED','PENDING','FAILED','DENIED')),
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "admin_audit_objectId_createdAt_idx" ON "admin_audit"("objectId", "createdAt");
CREATE INDEX "admin_audit_operator_createdAt_idx" ON "admin_audit"("operator", "createdAt");
CREATE INDEX "admin_audit_createdAt_idx" ON "admin_audit"("createdAt");
