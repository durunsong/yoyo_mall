CREATE TABLE "rate_versions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pair" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "base" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "rate" DECIMAL(24,12) NOT NULL,
    "source" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "adjustment" DECIMAL(9,4) NOT NULL,
    "precision" INTEGER NOT NULL,
    "rounding" TEXT NOT NULL,
    "ending" TEXT,
    "reversible" BOOLEAN NOT NULL,
    "operator" TEXT NOT NULL,
    "restoredFrom" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ("rate" > 0 AND "adjustment" > -100 AND "startsAt" < "endsAt" AND "base" <> "target")
);
CREATE UNIQUE INDEX "rate_versions_pair_revision_key" ON "rate_versions"("pair", "revision");
