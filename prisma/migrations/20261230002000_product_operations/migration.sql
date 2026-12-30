-- AlterTable
ALTER TABLE "products" ADD COLUMN     "brand" TEXT,
ADD COLUMN     "saleCountries" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "saleFrom" TIMESTAMP(3),
ADD COLUMN     "saleUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "inventory" ADD COLUMN     "lowStockSince" TIMESTAMP(3),
ADD COLUMN     "stockCycle" INTEGER NOT NULL DEFAULT 0;

-- Row-level transition runs in the same transaction as holds, release, fulfillment or manual edits.
CREATE FUNCTION inventory_alert_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.quantity - NEW."reservedQuantity" > NEW."lowStockThreshold" THEN
    NEW."lowStockSince" := NULL;
  ELSIF TG_OP = 'INSERT' OR OLD.quantity - OLD."reservedQuantity" > OLD."lowStockThreshold" THEN
    NEW."stockCycle" := NEW."stockCycle" + 1;
    NEW."lowStockSince" := CURRENT_TIMESTAMP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inventory_alert_transition BEFORE INSERT OR UPDATE OF quantity, "reservedQuantity", "lowStockThreshold"
  ON inventory FOR EACH ROW EXECUTE FUNCTION inventory_alert_transition();
