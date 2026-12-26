-- ArtifactMessage: real authors + which twin spoke
ALTER TABLE "ArtifactMessage" ADD COLUMN "authorUserId" TEXT;
ALTER TABLE "ArtifactMessage" ADD COLUMN "authorProfileId" INTEGER;
ALTER TABLE "ArtifactMessage" ADD COLUMN "speakerProfileId" INTEGER;

-- Activity: sand artifact/message targets
ALTER TABLE "Activity" ADD COLUMN "targetArtifactId" TEXT;
ALTER TABLE "Activity" ADD COLUMN "targetMessageId" TEXT;

CREATE INDEX "ArtifactMessage_authorProfileId_createdAt_idx" ON "ArtifactMessage"("authorProfileId", "createdAt");
CREATE INDEX "ArtifactMessage_speakerProfileId_createdAt_idx" ON "ArtifactMessage"("speakerProfileId", "createdAt");
CREATE INDEX "Activity_targetArtifactId_createdAt_idx" ON "Activity"("targetArtifactId", "createdAt");
CREATE INDEX "Activity_createdAt_idx" ON "Activity"("createdAt");

ALTER TABLE "ArtifactMessage" ADD CONSTRAINT "ArtifactMessage_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ArtifactMessage" ADD CONSTRAINT "ArtifactMessage_authorProfileId_fkey" FOREIGN KEY ("authorProfileId") REFERENCES "UserProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ArtifactMessage" ADD CONSTRAINT "ArtifactMessage_speakerProfileId_fkey" FOREIGN KEY ("speakerProfileId") REFERENCES "UserProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Activity" ADD CONSTRAINT "Activity_targetArtifactId_fkey" FOREIGN KEY ("targetArtifactId") REFERENCES "Artifact"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_targetMessageId_fkey" FOREIGN KEY ("targetMessageId") REFERENCES "ArtifactMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill human chat authors from the username formerly stashed in model
UPDATE "ArtifactMessage" AS m
SET
  "authorProfileId" = p.id,
  "authorUserId" = p."userId",
  "speakerProfileId" = p.id
FROM "UserProfile" AS p
WHERE m.provider = 'public-chat-user'
  AND m."authorProfileId" IS NULL
  AND m.model IS NOT NULL
  AND lower(p.username) = lower(m.model);

-- Owner twin for existing AI chat replies (via the conversation's artifact)
UPDATE "ArtifactMessage" AS m
SET "speakerProfileId" = a."userProfileId"
FROM "ArtifactConversation" AS c
JOIN "Artifact" AS a ON a.id = c."artifactId"
WHERE m."conversationId" = c.id
  AND m.provider = 'public-chat-ai'
  AND m."speakerProfileId" IS NULL;
