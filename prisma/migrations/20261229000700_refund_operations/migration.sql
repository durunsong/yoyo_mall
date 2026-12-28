-- CreateEnum
CREATE TYPE "RefundState" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "refund_operations" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "fullBalance" BOOLEAN NOT NULL,
    "amountMinor" DECIMAL(12,0) NOT NULL,
    "currency" TEXT NOT NULL,
    "state" "RefundState" NOT NULL DEFAULT 'PENDING',
    "providerRefundId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "succeededAt" TIMESTAMP(3),

    CONSTRAINT "refund_operations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "refund_operations_providerRefundId_key" ON "refund_operations"("providerRefundId");

-- CreateIndex
CREATE INDEX "refund_operations_paymentId_state_idx" ON "refund_operations"("paymentId", "state");

-- AddForeignKey
ALTER TABLE "refund_operations" ADD CONSTRAINT "refund_operations_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
