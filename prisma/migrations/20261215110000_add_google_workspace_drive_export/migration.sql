ALTER TABLE "ResearchProject"
ADD COLUMN "driveFolderId" TEXT;

CREATE TABLE "GoogleWorkspaceConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "encryptedRefreshToken" TEXT NOT NULL,
    "encryptedAccessToken" TEXT NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoogleWorkspaceConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GoogleWorkspaceConnection_userId_key"
ON "GoogleWorkspaceConnection"("userId");

ALTER TABLE "GoogleWorkspaceConnection"
ADD CONSTRAINT "GoogleWorkspaceConnection_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ProjectGoogleDriveFolder" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "driveFolderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProjectGoogleDriveFolder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProjectGoogleDriveFolder_projectId_userId_key"
ON "ProjectGoogleDriveFolder"("projectId", "userId");

CREATE INDEX "ProjectGoogleDriveFolder_userId_idx"
ON "ProjectGoogleDriveFolder"("userId");

ALTER TABLE "ProjectGoogleDriveFolder"
ADD CONSTRAINT "ProjectGoogleDriveFolder_projectId_fkey"
FOREIGN KEY ("projectId") REFERENCES "ResearchProject"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProjectGoogleDriveFolder"
ADD CONSTRAINT "ProjectGoogleDriveFolder_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
