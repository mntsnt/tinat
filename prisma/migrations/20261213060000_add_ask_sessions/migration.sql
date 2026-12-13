-- CreateTable
CREATE TABLE "AskSession" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AskSession_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "AskQuestion" ADD COLUMN "sessionId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "AskSession_profileId_slug_key" ON "AskSession"("profileId", "slug");

-- CreateIndex
CREATE INDEX "AskSession_profileId_isDefault_idx" ON "AskSession"("profileId", "isDefault");

-- CreateIndex
CREATE INDEX "AskQuestion_profileId_sessionId_status_idx" ON "AskQuestion"("profileId", "sessionId", "status");

-- AddForeignKey
ALTER TABLE "AskSession" ADD CONSTRAINT "AskSession_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "AskProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AskQuestion" ADD CONSTRAINT "AskQuestion_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AskSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
