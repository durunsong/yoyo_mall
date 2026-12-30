-- Align fresh rows with the existing Prisma and storefront defaults. Never rename an existing shop.
ALTER TABLE "system_settings" ALTER COLUMN "siteName" SET DEFAULT 'Yobuy';
