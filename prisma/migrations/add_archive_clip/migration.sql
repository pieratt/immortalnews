CREATE TABLE IF NOT EXISTS "ArchiveClip" (
  "id" SERIAL NOT NULL,
  "urlId" INTEGER NOT NULL,
  "embedding" DOUBLE PRECISION[],
  "clusters" JSONB,
  "error" TEXT,
  "embeddedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ArchiveClip_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ArchiveClip_urlId_key" ON "ArchiveClip"("urlId");
CREATE INDEX IF NOT EXISTS "ArchiveClip_embeddedAt_idx" ON "ArchiveClip"("embeddedAt");

ALTER TABLE "ArchiveClip"
  ADD CONSTRAINT "ArchiveClip_urlId_fkey"
  FOREIGN KEY ("urlId") REFERENCES "URL"("id") ON DELETE CASCADE ON UPDATE CASCADE;
