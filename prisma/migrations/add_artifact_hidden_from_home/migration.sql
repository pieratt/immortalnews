-- Admin hide: keep URL + profile lists; omit from site-wide home/nav feeds.
ALTER TABLE "Artifact" ADD COLUMN IF NOT EXISTS "hiddenFromHome" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Artifact_hiddenFromHome_visibility_updatedAt_idx"
  ON "Artifact"("hiddenFromHome", "visibility", "updatedAt");
