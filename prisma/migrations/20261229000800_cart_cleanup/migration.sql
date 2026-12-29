-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "sourceCartItemId" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "cartCleanedAt" TIMESTAMP(3),
ADD COLUMN     "resumedPayment" BOOLEAN NOT NULL DEFAULT false;
