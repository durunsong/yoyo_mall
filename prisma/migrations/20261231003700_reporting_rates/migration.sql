CREATE TABLE "reporting_rates" (
 "id" TEXT PRIMARY KEY, "base" TEXT NOT NULL, "target" TEXT NOT NULL,
 "timeZone" TEXT NOT NULL, "day" TEXT NOT NULL, "rate" DECIMAL(24,12) NOT NULL CHECK (rate > 0),
 "source" TEXT NOT NULL, "operator" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("timeZone", "target", "day", "base")
);
