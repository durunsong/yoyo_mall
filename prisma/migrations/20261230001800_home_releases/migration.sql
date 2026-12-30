CREATE TABLE "home_releases" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scope" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "modules" JSONB NOT NULL,
    "banners" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "restoredFrom" TEXT,
    "editedBy" TEXT NOT NULL,
    "publishedBy" TEXT,
    "publishedAt" TIMESTAMP(3),
    "withdrawnBy" TEXT,
    "withdrawnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CHECK ("startsAt" < "endsAt")
);
CREATE INDEX "home_releases_scope_startsAt_endsAt_idx" ON "home_releases"("scope", "startsAt", "endsAt");
