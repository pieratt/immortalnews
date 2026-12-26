-- Snapshot prompt + model on each revision so Test/Build versions are inspectable units.
ALTER TABLE "ArtifactRevision" ADD COLUMN IF NOT EXISTS "promptSnapshot" TEXT;
ALTER TABLE "ArtifactRevision" ADD COLUMN IF NOT EXISTS "model" TEXT;
ALTER TABLE "ArtifactRevision" ADD COLUMN IF NOT EXISTS "provider" TEXT;
