-- Reply targeting: parent message + denormalized one-line footprint for UI.
ALTER TABLE "ArtifactMessage"
  ADD COLUMN IF NOT EXISTS "parentMessageId" TEXT,
  ADD COLUMN IF NOT EXISTS "parentExcerpt" TEXT,
  ADD COLUMN IF NOT EXISTS "parentWho" TEXT,
  ADD COLUMN IF NOT EXISTS "parentHref" TEXT;

CREATE INDEX IF NOT EXISTS "ArtifactMessage_parentMessageId_idx"
  ON "ArtifactMessage"("parentMessageId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ArtifactMessage_parentMessageId_fkey'
  ) THEN
    ALTER TABLE "ArtifactMessage"
      ADD CONSTRAINT "ArtifactMessage_parentMessageId_fkey"
      FOREIGN KEY ("parentMessageId") REFERENCES "ArtifactMessage"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
