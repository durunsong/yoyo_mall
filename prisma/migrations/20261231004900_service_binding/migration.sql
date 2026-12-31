-- Legacy bilingual approvals keep their existing semantics. Never infer approval for a translation.
ALTER TABLE "service_releases"
  ADD COLUMN "draftFrom" TEXT,
  ADD COLUMN "draftRevision" TEXT,
  ADD COLUMN "approvedFrom" TEXT,
  ADD COLUMN "approvedRevision" TEXT;
