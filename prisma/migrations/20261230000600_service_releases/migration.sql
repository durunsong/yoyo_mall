CREATE TABLE "service_releases" (
  "scope" TEXT NOT NULL,
  "locale" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "draft" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "approved" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "source" TEXT NOT NULL DEFAULT '',
  "publishedVersion" INTEGER,
  CONSTRAINT "service_releases_pkey" PRIMARY KEY ("scope", "locale", "slug")
);
