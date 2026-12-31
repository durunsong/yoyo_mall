CREATE TABLE "language_packs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "locale" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "language_packs_locale_createdAt_idx" ON "language_packs"("locale", "createdAt");
CREATE TABLE "language_pack_heads" (
    "locale" TEXT NOT NULL PRIMARY KEY,
    "packId" TEXT NOT NULL REFERENCES "language_packs"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "revision" INTEGER NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX "language_pack_heads_packId_key" ON "language_pack_heads"("packId");
