-- Live progress detail for running generation attempts, surfaced in the
-- build-status bar (e.g. "Verifying 6 links", "Waiting on claude-sonnet-4-6").
ALTER TABLE "ArtifactGenerationAttempt" ADD COLUMN IF NOT EXISTS "stage" TEXT;
