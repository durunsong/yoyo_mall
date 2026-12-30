CREATE TABLE "translation_work" (
    "resource" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "sourceVersion" TEXT NOT NULL,
    "liveVersion" TEXT NOT NULL,
    "verifiedSource" TEXT,
    "verifiedLive" TEXT,
    "draft" TEXT,
    "state" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "operator" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    PRIMARY KEY ("resource", "field", "locale")
);
