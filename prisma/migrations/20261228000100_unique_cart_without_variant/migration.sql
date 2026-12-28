-- Preflight: report duplicate groups without deleting or merging customer data.
DO $$
DECLARE conflicts bigint;
BEGIN
  SELECT count(*) INTO conflicts FROM (
    SELECT 1 FROM "cart_items" WHERE "variantId" IS NULL
    GROUP BY "userId", "productId" HAVING count(*) > 1
  ) duplicates;
  IF conflicts > 0 THEN
    RAISE EXCEPTION 'cart_items: % duplicate unvarianted groups; reconcile before retrying', conflicts;
  END IF;
END $$;

CREATE UNIQUE INDEX "cart_items_no_variant_key"
  ON "cart_items" ("userId", "productId") WHERE "variantId" IS NULL;
