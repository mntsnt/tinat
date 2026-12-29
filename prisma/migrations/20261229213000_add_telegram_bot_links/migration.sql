-- Create dedicated TelegramConnection table (matches OrcidConnection / ZoteroConnection pattern)
CREATE TABLE IF NOT EXISTS "TelegramConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "username" TEXT,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelegramConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TelegramConnection_userId_key"
ON "TelegramConnection"("userId");

CREATE UNIQUE INDEX IF NOT EXISTS "TelegramConnection_chatId_key"
ON "TelegramConnection"("chatId");

ALTER TABLE "TelegramConnection"
ADD CONSTRAINT "TelegramConnection_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- Create short-lived single-use Telegram link tokens table
CREATE TABLE IF NOT EXISTS "TelegramLinkToken" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelegramLinkToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TelegramLinkToken_token_key"
ON "TelegramLinkToken"("token");

CREATE INDEX IF NOT EXISTS "TelegramLinkToken_userId_idx"
ON "TelegramLinkToken"("userId");

CREATE INDEX IF NOT EXISTS "TelegramLinkToken_expiresAt_idx"
ON "TelegramLinkToken"("expiresAt");

ALTER TABLE "TelegramLinkToken"
ADD CONSTRAINT "TelegramLinkToken_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
