-- CreateEnum
CREATE TYPE "ShipmentNotice" AS ENUM ('PENDING', 'SENDING', 'FAILED', 'SENT');

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "notification" "ShipmentNotice",
ADD COLUMN     "notifiedAt" TIMESTAMP(3),
ADD COLUMN     "operationId" TEXT;

-- CreateTable
CREATE TABLE "order_actions" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "result" "OrderStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_actions_orderId_idx" ON "order_actions"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_operationId_key" ON "shipments"("operationId");

-- AddForeignKey
ALTER TABLE "order_actions" ADD CONSTRAINT "order_actions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
