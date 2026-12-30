CREATE TABLE "order_returns" (
 "id" TEXT PRIMARY KEY, "itemId" TEXT NOT NULL REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "quantity" INTEGER NOT NULL CHECK ("quantity" > 0), "kind" TEXT NOT NULL, "reason" TEXT NOT NULL,
 "locale" TEXT NOT NULL, "revision" INTEGER NOT NULL, "policy" TEXT[] NOT NULL,
 "stage" TEXT NOT NULL DEFAULT 'REQUESTED', "review" TEXT, "tracking" TEXT, "disposition" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "order_returns_itemId_idx" ON "order_returns"("itemId");
ALTER TABLE "refund_operations" ADD COLUMN "returnId" TEXT REFERENCES "order_returns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "refund_operations_returnId_idx" ON "refund_operations"("returnId");
