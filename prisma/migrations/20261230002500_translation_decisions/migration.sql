CREATE TABLE "translation_decisions" (
    "id" SERIAL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "sourceVersion" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "restoredFrom" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "translation_decisions_key_id_idx" ON "translation_decisions"("key", "id");
CREATE INDEX "translation_decisions_resource_action_idx" ON "translation_decisions"("resource", "action");
