-- Per-link like / save / click inside Surf objects.
CREATE TABLE IF NOT EXISTS "ArtifactLinkReaction" (
    "id" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArtifactLinkReaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ArtifactLinkReaction_userId_artifactId_url_kind_key"
    ON "ArtifactLinkReaction"("userId", "artifactId", "url", "kind");

CREATE INDEX IF NOT EXISTS "ArtifactLinkReaction_artifactId_kind_url_idx"
    ON "ArtifactLinkReaction"("artifactId", "kind", "url");

CREATE INDEX IF NOT EXISTS "ArtifactLinkReaction_artifactId_url_idx"
    ON "ArtifactLinkReaction"("artifactId", "url");

CREATE INDEX IF NOT EXISTS "ArtifactLinkReaction_userId_idx"
    ON "ArtifactLinkReaction"("userId");

DO $$ BEGIN
  ALTER TABLE "ArtifactLinkReaction" ADD CONSTRAINT "ArtifactLinkReaction_artifactId_fkey"
    FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "ArtifactLinkReaction" ADD CONSTRAINT "ArtifactLinkReaction_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
