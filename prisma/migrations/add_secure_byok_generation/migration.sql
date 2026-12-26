ALTER TABLE "Artifact"
  ADD COLUMN "generationLockId" TEXT,
  ADD COLUMN "generationLockUntil" TIMESTAMP(3);

CREATE UNIQUE INDEX "Artifact_generationLockId_key" ON "Artifact"("generationLockId");

CREATE TABLE "AIProviderCredential" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "encryptedPayload" TEXT NOT NULL,
  "iv" TEXT NOT NULL,
  "authTag" TEXT NOT NULL,
  "keyVersion" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "lastFour" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "validatedAt" TIMESTAMP(3),
  "lastErrorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AIProviderCredential_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AIProviderCredential_userId_provider_key" ON "AIProviderCredential"("userId", "provider");
CREATE INDEX "AIProviderCredential_userId_status_idx" ON "AIProviderCredential"("userId", "status");

CREATE TABLE "AIProviderPreference" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'anthropic',
  "model" TEXT NOT NULL DEFAULT 'claude-sonnet-4-6',
  "capabilityMap" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AIProviderPreference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AIProviderPreference_userId_key" ON "AIProviderPreference"("userId");

CREATE TABLE "ArtifactGenerationAttempt" (
  "id" TEXT NOT NULL,
  "artifactId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'running',
  "attemptCount" INTEGER NOT NULL DEFAULT 1,
  "prompt" TEXT NOT NULL,
  "displayPrompt" TEXT,
  "safeErrorCode" TEXT,
  "userMessageId" TEXT,
  "assistantMessageId" TEXT,
  "resultRevisionId" TEXT,
  "ipHash" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ArtifactGenerationAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ArtifactGenerationAttempt_userId_idempotencyKey_key"
  ON "ArtifactGenerationAttempt"("userId", "idempotencyKey");
CREATE INDEX "ArtifactGenerationAttempt_artifactId_status_createdAt_idx"
  ON "ArtifactGenerationAttempt"("artifactId", "status", "createdAt");
CREATE INDEX "ArtifactGenerationAttempt_userId_createdAt_idx"
  ON "ArtifactGenerationAttempt"("userId", "createdAt");
CREATE INDEX "ArtifactGenerationAttempt_ipHash_createdAt_idx"
  ON "ArtifactGenerationAttempt"("ipHash", "createdAt");

ALTER TABLE "AIProviderCredential"
  ADD CONSTRAINT "AIProviderCredential_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AIProviderPreference"
  ADD CONSTRAINT "AIProviderPreference_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArtifactGenerationAttempt"
  ADD CONSTRAINT "ArtifactGenerationAttempt_artifactId_fkey"
  FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArtifactGenerationAttempt"
  ADD CONSTRAINT "ArtifactGenerationAttempt_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArtifactGenerationAttempt"
  ADD CONSTRAINT "ArtifactGenerationAttempt_userMessageId_fkey"
  FOREIGN KEY ("userMessageId") REFERENCES "ArtifactMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ArtifactGenerationAttempt"
  ADD CONSTRAINT "ArtifactGenerationAttempt_assistantMessageId_fkey"
  FOREIGN KEY ("assistantMessageId") REFERENCES "ArtifactMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ArtifactGenerationAttempt"
  ADD CONSTRAINT "ArtifactGenerationAttempt_resultRevisionId_fkey"
  FOREIGN KEY ("resultRevisionId") REFERENCES "ArtifactRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
