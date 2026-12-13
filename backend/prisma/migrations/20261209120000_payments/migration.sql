-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "claimCount" INTEGER NOT NULL,
    "reference" TEXT,
    "note" TEXT,
    "paidBy" TEXT NOT NULL,
    "paidById" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "claims" ADD COLUMN "paymentId" TEXT;

-- CreateIndex
CREATE INDEX "payments_facilityId_idx" ON "payments"("facilityId");

-- CreateIndex
CREATE INDEX "payments_paidAt_idx" ON "payments"("paidAt");

-- CreateIndex
CREATE INDEX "claims_paymentId_idx" ON "claims"("paymentId");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
