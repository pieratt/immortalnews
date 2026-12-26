-- Shared JSON memory for sandboxed objects (counters, guestbooks, polls).
CREATE TABLE IF NOT EXISTS "ArtifactState" (
    "artifactId" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArtifactState_pkey" PRIMARY KEY ("artifactId")
);

DO $$ BEGIN
  ALTER TABLE "ArtifactState" ADD CONSTRAINT "ArtifactState_artifactId_fkey"
    FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
