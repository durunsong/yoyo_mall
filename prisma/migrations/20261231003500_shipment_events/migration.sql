CREATE TABLE "shipment_events" (
  "id" TEXT PRIMARY KEY REFERENCES "order_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "shipmentId" TEXT NOT NULL REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "stage" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "applied" BOOLEAN NOT NULL,
  UNIQUE ("shipmentId", "occurredAt", "stage")
);
