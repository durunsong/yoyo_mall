-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "cancelAfter" TIMESTAMP(3),
ADD COLUMN     "cancellationBy" TEXT,
ADD COLUMN     "cancellationError" TEXT,
ADD COLUMN     "cancellationStartedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "orders_status_cancelAfter_idx" ON "orders"("status", "cancelAfter");
