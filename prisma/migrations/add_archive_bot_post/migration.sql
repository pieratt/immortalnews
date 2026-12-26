CREATE TABLE IF NOT EXISTS "ArchiveBotPost" (
  "id" SERIAL NOT NULL,
  "profileId" INTEGER NOT NULL,
  "urlId" INTEGER NOT NULL,
  "quoteId" INTEGER NOT NULL,
  "slot" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ArchiveBotPost_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ArchiveBotPost_profileId_urlId_key" ON "ArchiveBotPost"("profileId", "urlId");
CREATE INDEX IF NOT EXISTS "ArchiveBotPost_profileId_createdAt_idx" ON "ArchiveBotPost"("profileId", "createdAt");
CREATE INDEX IF NOT EXISTS "ArchiveBotPost_quoteId_idx" ON "ArchiveBotPost"("quoteId");
CREATE INDEX IF NOT EXISTS "ArchiveBotPost_urlId_idx" ON "ArchiveBotPost"("urlId");

ALTER TABLE "ArchiveBotPost"
  ADD CONSTRAINT "ArchiveBotPost_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "UserProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ArchiveBotPost"
  ADD CONSTRAINT "ArchiveBotPost_urlId_fkey"
  FOREIGN KEY ("urlId") REFERENCES "URL"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ArchiveBotPost"
  ADD CONSTRAINT "ArchiveBotPost_quoteId_fkey"
  FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
