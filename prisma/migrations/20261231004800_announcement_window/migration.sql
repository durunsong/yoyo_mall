ALTER TABLE "announcements" ADD COLUMN "startsAt" TIMESTAMP(3), ADD COLUMN "endsAt" TIMESTAMP(3),
ADD CONSTRAINT "announcement_window" CHECK (("startsAt" IS NULL AND "endsAt" IS NULL) OR
 ("startsAt" IS NOT NULL AND "endsAt" IS NOT NULL AND "startsAt" < "endsAt"));
