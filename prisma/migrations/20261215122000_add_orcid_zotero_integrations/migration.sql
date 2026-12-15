CREATE TABLE "OrcidConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orcidId" TEXT NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrcidConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrcidConnection_userId_key"
ON "OrcidConnection"("userId");

CREATE UNIQUE INDEX "OrcidConnection_orcidId_key"
ON "OrcidConnection"("orcidId");

ALTER TABLE "OrcidConnection"
ADD CONSTRAINT "OrcidConnection_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ZoteroConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "zoteroUserId" TEXT NOT NULL,
    "encryptedApiKey" TEXT NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ZoteroConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ZoteroConnection_userId_key"
ON "ZoteroConnection"("userId");

ALTER TABLE "ZoteroConnection"
ADD CONSTRAINT "ZoteroConnection_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ZoteroOAuthRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "oauthToken" TEXT NOT NULL,
    "encryptedTokenSecret" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ZoteroOAuthRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ZoteroOAuthRequest_userId_key"
ON "ZoteroOAuthRequest"("userId");

CREATE UNIQUE INDEX "ZoteroOAuthRequest_oauthToken_key"
ON "ZoteroOAuthRequest"("oauthToken");

CREATE INDEX "ZoteroOAuthRequest_expiresAt_idx"
ON "ZoteroOAuthRequest"("expiresAt");

ALTER TABLE "ZoteroOAuthRequest"
ADD CONSTRAINT "ZoteroOAuthRequest_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ProjectZoteroReference" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "importedById" TEXT NOT NULL,
    "zoteroUserId" TEXT NOT NULL,
    "itemKey" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "creators" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "publicationDate" TEXT,
    "publicationTitle" TEXT,
    "doi" TEXT,
    "url" TEXT,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProjectZoteroReference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProjectZoteroReference_projectId_zoteroUserId_itemKey_key"
ON "ProjectZoteroReference"("projectId", "zoteroUserId", "itemKey");

CREATE INDEX "ProjectZoteroReference_projectId_importedAt_idx"
ON "ProjectZoteroReference"("projectId", "importedAt");

ALTER TABLE "ProjectZoteroReference"
ADD CONSTRAINT "ProjectZoteroReference_projectId_fkey"
FOREIGN KEY ("projectId") REFERENCES "ResearchProject"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProjectZoteroReference"
ADD CONSTRAINT "ProjectZoteroReference_importedById_fkey"
FOREIGN KEY ("importedById") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
