-- Ruang Pulih Plus: prepaid 30-day membership (trial price Rp15.000) that waives the consultation admin fee and
-- unlocks extra "Hias toples" decorations for Toples Bersyukur. Notes stay free to write and read.

-- AlterTable
ALTER TABLE "PlatformSettings" ADD COLUMN     "plusPrice" INTEGER NOT NULL DEFAULT 15000;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "platformFeeWaived" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "GratitudeJarDecor" (
    "userId" UUID NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'classic',
    "motif" TEXT NOT NULL DEFAULT 'plain',
    "lid" TEXT NOT NULL DEFAULT 'plain',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GratitudeJarDecor_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "PlusPurchase" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "snapToken" TEXT,
    "snapRedirectUrl" TEXT,
    "transactionStatus" TEXT,
    "midtransTransactionId" TEXT,
    "paymentType" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "refundRequired" BOOLEAN NOT NULL DEFAULT false,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlusPurchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlusPurchase_orderId_key" ON "PlusPurchase"("orderId");

-- CreateIndex
CREATE INDEX "PlusPurchase_userId_status_endsAt_idx" ON "PlusPurchase"("userId", "status", "endsAt");

-- CreateIndex
CREATE INDEX "PlusPurchase_status_paidAt_idx" ON "PlusPurchase"("status", "paidAt");

-- AddForeignKey
ALTER TABLE "GratitudeJarDecor" ADD CONSTRAINT "GratitudeJarDecor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlusPurchase" ADD CONSTRAINT "PlusPurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
