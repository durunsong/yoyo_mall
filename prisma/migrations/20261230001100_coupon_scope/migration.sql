-- NULL/NULL retains the pre-market policy. Never infer a denomination by backfilling.
ALTER TABLE "coupons" ADD COLUMN "marketId" TEXT, ADD COLUMN "currency" TEXT,
  ADD CONSTRAINT "coupon_scope_pair" CHECK (
    ("marketId" IS NULL AND "currency" IS NULL) OR
    ("marketId" IS NOT NULL AND length("marketId") > 0 AND "currency" IS NOT NULL AND "currency" ~ '^[A-Z]{3}$')
  );
