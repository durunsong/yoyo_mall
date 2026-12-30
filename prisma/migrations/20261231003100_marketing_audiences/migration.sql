-- Keep operator-maintained attributes out of account profile responses. Neither table grants consent.
CREATE TABLE "marketing_profiles" (
  "userId" TEXT PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "country" TEXT,
  "locale" TEXT,
  "revision" INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE "audience_groups" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE,
  "filter" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1
);
