-- CreateEnum
CREATE TYPE "GameStatus" AS ENUM ('LOBBY', 'LIVE', 'FINISHED');

-- CreateTable
CREATE TABLE "GameRoom" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "hostUserId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "packSlug" TEXT NOT NULL DEFAULT 'custom',
    "description" TEXT,
    "status" "GameStatus" NOT NULL DEFAULT 'LOBBY',
    "questionsJson" JSONB NOT NULL,
    "wrongPenaltyMs" INTEGER NOT NULL DEFAULT 3000,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GamePlayer" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "clientToken" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#059669',
    "currentIndex" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "wrongCount" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER NOT NULL DEFAULT 0,
    "penaltyMs" INTEGER NOT NULL DEFAULT 0,
    "finishedAt" TIMESTAMP(3),
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GamePlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameAnswer" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "questionIndex" INTEGER NOT NULL,
    "selectedIndex" INTEGER NOT NULL,
    "isCorrect" BOOLEAN NOT NULL,
    "responseMs" INTEGER NOT NULL DEFAULT 0,
    "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GameRoom_code_key" ON "GameRoom"("code");
CREATE INDEX "GameRoom_hostUserId_createdAt_idx" ON "GameRoom"("hostUserId", "createdAt");
CREATE INDEX "GameRoom_status_expiresAt_idx" ON "GameRoom"("status", "expiresAt");
CREATE UNIQUE INDEX "GamePlayer_roomId_clientToken_key" ON "GamePlayer"("roomId", "clientToken");
CREATE INDEX "GamePlayer_roomId_finishedAt_score_idx" ON "GamePlayer"("roomId", "finishedAt", "score");
CREATE UNIQUE INDEX "GameAnswer_playerId_questionIndex_key" ON "GameAnswer"("playerId", "questionIndex");

-- AddForeignKey
ALTER TABLE "GameRoom" ADD CONSTRAINT "GameRoom_hostUserId_fkey" FOREIGN KEY ("hostUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GamePlayer" ADD CONSTRAINT "GamePlayer_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "GameRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GameAnswer" ADD CONSTRAINT "GameAnswer_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
