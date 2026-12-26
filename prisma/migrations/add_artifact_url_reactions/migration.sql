-- Extend Like and Collect ("Relink") beyond posts so sand chats/objects
-- (Artifact) and individual links (URL) can be liked and saved with the same
-- structures. postId relaxes to nullable; exactly one of postId / artifactId /
-- urlId is set per row (enforced in app code).

-- Like → artifacts + urls
ALTER TABLE "Like" ALTER COLUMN "postId" DROP NOT NULL;
ALTER TABLE "Like" ADD COLUMN IF NOT EXISTS "artifactId" TEXT;
ALTER TABLE "Like" ADD COLUMN IF NOT EXISTS "urlId" INTEGER;

DO $$ BEGIN
  ALTER TABLE "Like" ADD CONSTRAINT "Like_artifactId_fkey"
    FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Like" ADD CONSTRAINT "Like_urlId_fkey"
    FOREIGN KEY ("urlId") REFERENCES "URL"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Like_userId_artifactId_key" ON "Like"("userId", "artifactId");
CREATE UNIQUE INDEX IF NOT EXISTS "Like_userId_urlId_key" ON "Like"("userId", "urlId");
CREATE INDEX IF NOT EXISTS "Like_artifactId_idx" ON "Like"("artifactId");
CREATE INDEX IF NOT EXISTS "Like_urlId_idx" ON "Like"("urlId");

-- Collect ("Relink") → artifacts + urls. Guests have no profile, so
-- userProfileId relaxes to nullable as well.
ALTER TABLE "Relink" ALTER COLUMN "postId" DROP NOT NULL;
ALTER TABLE "Relink" ALTER COLUMN "userProfileId" DROP NOT NULL;
ALTER TABLE "Relink" ADD COLUMN IF NOT EXISTS "artifactId" TEXT;
ALTER TABLE "Relink" ADD COLUMN IF NOT EXISTS "urlId" INTEGER;

DO $$ BEGIN
  ALTER TABLE "Relink" ADD CONSTRAINT "Relink_artifactId_fkey"
    FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Relink" ADD CONSTRAINT "Relink_urlId_fkey"
    FOREIGN KEY ("urlId") REFERENCES "URL"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Relink_userId_artifactId_key" ON "Relink"("userId", "artifactId");
CREATE UNIQUE INDEX IF NOT EXISTS "Relink_userId_urlId_key" ON "Relink"("userId", "urlId");
CREATE INDEX IF NOT EXISTS "Relink_artifactId_idx" ON "Relink"("artifactId");
CREATE INDEX IF NOT EXISTS "Relink_urlId_idx" ON "Relink"("urlId");
