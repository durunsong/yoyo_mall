-- No historic locale inference, mail backfill or new default for old accounts.
ALTER TABLE "orders" ADD COLUMN "transactionLocale" TEXT;
ALTER TABLE "user_profiles" ADD COLUMN "notificationLocale" TEXT;
ALTER TABLE "user_notifications" ADD COLUMN "messageLocale" TEXT,
  ADD COLUMN "emailState" TEXT;
