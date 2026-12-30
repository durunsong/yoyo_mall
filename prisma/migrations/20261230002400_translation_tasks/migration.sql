CREATE TABLE "translation_tasks" (
    "batch" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "sourceVersion" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "state" TEXT NOT NULL DEFAULT 'queued',
    "error" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    PRIMARY KEY ("batch", "key")
);
CREATE INDEX "translation_tasks_operator_locale_updatedAt_idx" ON "translation_tasks"("operator", "locale", "updatedAt");
