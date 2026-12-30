-- NULL preserves the bilingual legacy directory without inferring source languages.
ALTER TABLE "system_settings" ADD COLUMN "languageDirectory" JSONB;
