-- CreateTable
CREATE TABLE "store_pages" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "published" INTEGER,

    CONSTRAINT "store_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_page_versions" (
    "pageId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "header" BOOLEAN NOT NULL,
    "footer" BOOLEAN NOT NULL,
    "order" INTEGER NOT NULL,
    "author" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_page_versions_pkey" PRIMARY KEY ("pageId","version")
);

-- CreateIndex
CREATE UNIQUE INDEX "store_pages_scope_locale_slug_key" ON "store_pages"("scope", "locale", "slug");

-- AddForeignKey
ALTER TABLE "store_page_versions" ADD CONSTRAINT "store_page_versions_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "store_pages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
