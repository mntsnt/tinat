ALTER TABLE "StudyPayment"
  ADD COLUMN "paymentProvider" TEXT NOT NULL DEFAULT 'CHAPA',
  ADD COLUMN "paymentReference" TEXT,
  ADD COLUMN "verifyEtRequestId" TEXT,
  ADD COLUMN "failureReason" TEXT;

CREATE UNIQUE INDEX "StudyPayment_paymentReference_key"
  ON "StudyPayment"("paymentReference");
CREATE UNIQUE INDEX "StudyPayment_verifyEtRequestId_key"
  ON "StudyPayment"("verifyEtRequestId");
CREATE UNIQUE INDEX "StudyPayment_one_pending_telebirr_per_study_key"
  ON "StudyPayment"("studyId")
  WHERE "paymentProvider" = 'TELEBIRR' AND "status" = 'PENDING';

CREATE TABLE "PaymentReferenceClaim" (
  "reference" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentReferenceClaim_pkey" PRIMARY KEY ("reference")
);

INSERT INTO "PaymentReferenceClaim" ("reference", "source")
SELECT "transactionReference", 'COLLECTOR_FUNDING'
FROM "CollectorFundingVerification"
WHERE "bank" = 'telebirr'
ON CONFLICT ("reference") DO NOTHING;
