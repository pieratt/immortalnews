ALTER TABLE "Quote"
  ADD COLUMN IF NOT EXISTS "queueFrom" TEXT;

CREATE INDEX IF NOT EXISTS "Quote_visibility_queueFrom_idx" ON "Quote"("visibility", "queueFrom");

CREATE TABLE IF NOT EXISTS "ArchiveQueueClaim" (
  "id" SERIAL NOT NULL,
  "handle" TEXT NOT NULL,
  "urlId" INTEGER NOT NULL,
  "quoteId" INTEGER,
  "slot" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ArchiveQueueClaim_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ArchiveQueueClaim_urlId_key" ON "ArchiveQueueClaim"("urlId");
CREATE INDEX IF NOT EXISTS "ArchiveQueueClaim_handle_status_idx" ON "ArchiveQueueClaim"("handle", "status");
CREATE INDEX IF NOT EXISTS "ArchiveQueueClaim_quoteId_idx" ON "ArchiveQueueClaim"("quoteId");
CREATE INDEX IF NOT EXISTS "ArchiveQueueClaim_status_idx" ON "ArchiveQueueClaim"("status");

ALTER TABLE "ArchiveQueueClaim"
  ADD CONSTRAINT "ArchiveQueueClaim_urlId_fkey"
  FOREIGN KEY ("urlId") REFERENCES "URL"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ArchiveQueueClaim"
  ADD CONSTRAINT "ArchiveQueueClaim_quoteId_fkey"
  FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE SET NULL ON UPDATE CASCADE;
