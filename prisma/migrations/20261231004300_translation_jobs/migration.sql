ALTER TABLE "translation_tasks"
  ADD COLUMN "businessKey" TEXT,
  ADD COLUMN "strategyRevision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lane" TEXT NOT NULL DEFAULT 'legacy',
  ADD COLUMN "paused" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "nextAttempt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "lease" TEXT,
  ADD COLUMN "expires" TIMESTAMP(3);
-- Successful history is immutable. Unversioned work must not be sent automatically.
UPDATE "translation_tasks" SET "paused" = true,
  "receipt" = CASE WHEN state = 'running' AND receipt IS NULL THEN 'unknown' ELSE receipt END,
  state = 'failed', error = CASE WHEN state = 'running' OR receipt = 'unknown' THEN 'UNKNOWN' ELSE 'LEGACY' END
  WHERE state <> 'done';
CREATE UNIQUE INDEX "translation_tasks_businessKey_key" ON "translation_tasks"("businessKey");
CREATE INDEX "translation_tasks_state_paused_nextAttempt_idx" ON "translation_tasks"(state, paused, "nextAttempt");
CREATE INDEX "translation_tasks_state_lane_expires_idx" ON "translation_tasks"(state, lane, expires);
