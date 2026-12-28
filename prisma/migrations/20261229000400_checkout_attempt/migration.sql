-- AlterTable
ALTER TABLE "orders" ADD COLUMN "checkoutAttemptId" TEXT,
ADD COLUMN "checkoutDigest" TEXT;

-- CreateTable
CREATE TABLE "payment_initializations" (
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerTransactionId" TEXT,
    "paymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_initializations_pkey" PRIMARY KEY ("orderId")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_initializations_paymentId_key" ON "payment_initializations"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_initializations_provider_providerTransactionId_key" ON "payment_initializations"("provider", "providerTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "orders_userId_checkoutAttemptId_key" ON "orders"("userId", "checkoutAttemptId");

-- AddForeignKey
ALTER TABLE "payment_initializations" ADD CONSTRAINT "payment_initializations_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_initializations" ADD CONSTRAINT "payment_initializations_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
