-- CreateEnum
CREATE TYPE "CollectorWithdrawalStatus" AS ENUM ('PENDING', 'APPROVED', 'PAID', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "telebirrNumber" TEXT;

-- CreateTable
CREATE TABLE "CollectorWithdrawalRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "telebirrNumber" TEXT NOT NULL,
    "status" "CollectorWithdrawalStatus" NOT NULL DEFAULT 'PENDING',
    "paymentReference" TEXT,
    "adminNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CollectorWithdrawalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CollectorWithdrawalRequest_paymentReference_key" ON "CollectorWithdrawalRequest"("paymentReference");

-- CreateIndex
CREATE INDEX "CollectorWithdrawalRequest_userId_status_idx" ON "CollectorWithdrawalRequest"("userId", "status");

-- CreateIndex
CREATE INDEX "CollectorWithdrawalRequest_status_createdAt_idx" ON "CollectorWithdrawalRequest"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "CollectorWithdrawalRequest" ADD CONSTRAINT "CollectorWithdrawalRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectorWithdrawalRequest" ADD CONSTRAINT "CollectorWithdrawalRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
