-- Visual Cluster Network — M0 schema overhaul
--
-- DESTRUCTIVE: drops the three published-snapshot tables that powered
-- the old Kubrick-classified /pieratt, /pieratt/fashion, and /pieratt/mind
-- pages. URL.classificationData is left untouched — the column still
-- holds Kubrick JSON for existing rows, but nothing reads it anymore.
--
-- ADDITIVE: introduces the visual-cluster pipeline tables:
--   CaptureSession  - one extension scrape run per source
--   Image           - one scraped image, with optional CLIP embedding
--   UserCluster     - one karpathy k-means cluster per user
--
-- Before running this in production, back up the database. There is no
-- automated rollback. The `v-kubrick-final` git tag preserves the
-- pre-overhaul code.

-- -----------------------------------------------------------------
-- DROP legacy published-snapshot tables
-- -----------------------------------------------------------------

DROP TABLE IF EXISTS "FashionEdit";
DROP TABLE IF EXISTS "MindEdit";
DROP TABLE IF EXISTS "MirrorEdit";

-- -----------------------------------------------------------------
-- CREATE CaptureSession
-- -----------------------------------------------------------------

CREATE TABLE "CaptureSession" (
    "id" SERIAL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "sourceLabel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "CaptureSession_userId_fkey" FOREIGN KEY ("userId")
        REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CaptureSession_userId_startedAt_idx"
    ON "CaptureSession"("userId", "startedAt");

-- -----------------------------------------------------------------
-- CREATE Image
-- -----------------------------------------------------------------

CREATE TABLE "Image" (
    "id" SERIAL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "sessionId" INTEGER NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "bytesHash" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "embedding" DOUBLE PRECISION[],
    "embeddedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Image_userId_fkey" FOREIGN KEY ("userId")
        REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Image_sessionId_fkey" FOREIGN KEY ("sessionId")
        REFERENCES "CaptureSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Image_userId_bytesHash_key"
    ON "Image"("userId", "bytesHash");
CREATE INDEX "Image_userId_createdAt_idx"
    ON "Image"("userId", "createdAt");
CREATE INDEX "Image_sessionId_idx"
    ON "Image"("sessionId");
CREATE INDEX "Image_embeddedAt_idx"
    ON "Image"("embeddedAt");

-- -----------------------------------------------------------------
-- CREATE UserCluster
-- -----------------------------------------------------------------

CREATE TABLE "UserCluster" (
    "id" SERIAL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "centroid" DOUBLE PRECISION[],
    "memberImageIds" INTEGER[],
    "size" INTEGER NOT NULL DEFAULT 0,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserCluster_userId_fkey" FOREIGN KEY ("userId")
        REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "UserCluster_userId_size_idx"
    ON "UserCluster"("userId", "size");
CREATE INDEX "UserCluster_userId_generatedAt_idx"
    ON "UserCluster"("userId", "generatedAt");
