CREATE TABLE "Artifact" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "userProfileId" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "type" TEXT NOT NULL DEFAULT 'page',
  "visibility" TEXT NOT NULL DEFAULT 'public',
  "forkedFromId" TEXT,
  "currentRevisionId" TEXT,
  "publishedRevisionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Artifact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ArtifactRevision" (
  "id" TEXT NOT NULL,
  "artifactId" TEXT NOT NULL,
  "revisionNumber" INTEGER NOT NULL,
  "source" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtifactRevision_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ArtifactConversation" (
  "id" TEXT NOT NULL,
  "artifactId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ArtifactConversation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ArtifactMessage" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "provider" TEXT,
  "model" TEXT,
  "revisionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtifactMessage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Artifact_currentRevisionId_key" ON "Artifact"("currentRevisionId");
CREATE UNIQUE INDEX "Artifact_publishedRevisionId_key" ON "Artifact"("publishedRevisionId");
CREATE UNIQUE INDEX "Artifact_userProfileId_slug_key" ON "Artifact"("userProfileId", "slug");
CREATE INDEX "Artifact_userId_updatedAt_idx" ON "Artifact"("userId", "updatedAt");
CREATE INDEX "Artifact_userProfileId_visibility_updatedAt_idx" ON "Artifact"("userProfileId", "visibility", "updatedAt");
CREATE INDEX "Artifact_forkedFromId_idx" ON "Artifact"("forkedFromId");

CREATE UNIQUE INDEX "ArtifactRevision_artifactId_revisionNumber_key" ON "ArtifactRevision"("artifactId", "revisionNumber");
CREATE INDEX "ArtifactRevision_artifactId_createdAt_idx" ON "ArtifactRevision"("artifactId", "createdAt");

CREATE UNIQUE INDEX "ArtifactConversation_artifactId_key" ON "ArtifactConversation"("artifactId");

CREATE INDEX "ArtifactMessage_conversationId_createdAt_idx" ON "ArtifactMessage"("conversationId", "createdAt");
CREATE INDEX "ArtifactMessage_revisionId_idx" ON "ArtifactMessage"("revisionId");

ALTER TABLE "Artifact"
  ADD CONSTRAINT "Artifact_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Artifact"
  ADD CONSTRAINT "Artifact_userProfileId_fkey"
  FOREIGN KEY ("userProfileId") REFERENCES "UserProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Artifact"
  ADD CONSTRAINT "Artifact_forkedFromId_fkey"
  FOREIGN KEY ("forkedFromId") REFERENCES "Artifact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ArtifactRevision"
  ADD CONSTRAINT "ArtifactRevision_artifactId_fkey"
  FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Artifact"
  ADD CONSTRAINT "Artifact_currentRevisionId_fkey"
  FOREIGN KEY ("currentRevisionId") REFERENCES "ArtifactRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Artifact"
  ADD CONSTRAINT "Artifact_publishedRevisionId_fkey"
  FOREIGN KEY ("publishedRevisionId") REFERENCES "ArtifactRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ArtifactConversation"
  ADD CONSTRAINT "ArtifactConversation_artifactId_fkey"
  FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ArtifactMessage"
  ADD CONSTRAINT "ArtifactMessage_conversationId_fkey"
  FOREIGN KEY ("conversationId") REFERENCES "ArtifactConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ArtifactMessage"
  ADD CONSTRAINT "ArtifactMessage_revisionId_fkey"
  FOREIGN KEY ("revisionId") REFERENCES "ArtifactRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
