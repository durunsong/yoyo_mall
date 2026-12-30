-- Reserve IDs and current/retired slugs in one namespace per resource type.
-- Fail a conflicting migration rather than let a legacy URL change owners.
CREATE TABLE "catalog_paths" (
  "kind" TEXT NOT NULL,
  "segment" TEXT NOT NULL,
  "resource" TEXT NOT NULL,
  PRIMARY KEY ("kind", "segment")
);
INSERT INTO catalog_paths
SELECT 'products', id, id FROM products UNION SELECT 'products', slug, id FROM products
UNION SELECT 'categories', id, id FROM categories UNION SELECT 'categories', slug, id FROM categories;

CREATE FUNCTION reserve_catalog_path() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE part text;
BEGIN
  FOREACH part IN ARRAY ARRAY[NEW.id, NEW.slug] LOOP
    INSERT INTO catalog_paths(kind,segment,resource) VALUES (TG_TABLE_NAME,part,NEW.id)
      ON CONFLICT (kind,segment) DO UPDATE SET resource = EXCLUDED.resource
      WHERE catalog_paths.resource = EXCLUDED.resource;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Catalog path reserved' USING ERRCODE = '23505', CONSTRAINT = 'catalog_paths_pkey';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER preserve_product_path AFTER INSERT OR UPDATE OF slug ON products
  FOR EACH ROW EXECUTE FUNCTION reserve_catalog_path();
CREATE TRIGGER preserve_category_path AFTER INSERT OR UPDATE OF slug ON categories
  FOR EACH ROW EXECUTE FUNCTION reserve_catalog_path();
