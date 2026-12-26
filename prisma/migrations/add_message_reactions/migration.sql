-- Extend Like and Collect ("Relink") to individual chat messages
-- (ArtifactMessage) so every bubble in the sand feed can carry its own
-- heart + star. Exactly one of postId / artifactId / urlId / messageId is
-- set per row (enforced in app code).

-- Like → messages
ALTER TABLE "Like" ADD COLUMN IF NOT EXISTS "messageId" TEXT;

DO $$ BEGIN
  ALTER TABLE "Like" ADD CONSTRAINT "Like_messageId_fkey"
    FOREIGN KEY ("messageId") REFERENCES "ArtifactMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Like_userId_messageId_key" ON "Like"("userId", "messageId");
CREATE INDEX IF NOT EXISTS "Like_messageId_idx" ON "Like"("messageId");

-- Collect ("Relink") → messages
ALTER TABLE "Relink" ADD COLUMN IF NOT EXISTS "messageId" TEXT;

DO $$ BEGIN
  ALTER TABLE "Relink" ADD CONSTRAINT "Relink_messageId_fkey"
    FOREIGN KEY ("messageId") REFERENCES "ArtifactMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Relink_userId_messageId_key" ON "Relink"("userId", "messageId");
CREATE INDEX IF NOT EXISTS "Relink_messageId_idx" ON "Relink"("messageId");
