CREATE TABLE "rate_refreshes" (
    "pair" TEXT NOT NULL PRIMARY KEY,
    "source" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "intervalSeconds" INTEGER NOT NULL,
    "lifetimeSeconds" INTEGER NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "successAt" TIMESTAMP(3),
    "observedAt" TIMESTAMP(3),
    "failure" TEXT,
    "operator" TEXT NOT NULL,
    CHECK ("intervalSeconds" > 0 AND "lifetimeSeconds" >= "intervalSeconds")
);
