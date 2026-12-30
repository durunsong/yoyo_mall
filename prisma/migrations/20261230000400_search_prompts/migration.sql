CREATE TABLE "search_prompt_configs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "revision" INTEGER NOT NULL,
  "config" JSONB NOT NULL
);
