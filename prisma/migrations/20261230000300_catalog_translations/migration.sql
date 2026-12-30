CREATE TABLE "catalog_translations" (
    "resource" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sourceVersion" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "source" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "catalog_translations_pkey" PRIMARY KEY ("resource", "field", "locale")
);
