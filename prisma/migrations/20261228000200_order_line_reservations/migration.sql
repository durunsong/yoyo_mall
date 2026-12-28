-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('NONE', 'HELD', 'COMMITTED', 'RELEASED');

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "reservationInventoryId" TEXT,
ADD COLUMN     "reservationStatus" "ReservationStatus",
ADD COLUMN     "reservedUnits" INTEGER;
