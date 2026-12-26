-- Olde Tech: replies + reposts. A reply is just a Quote pointing at its
-- parent; a repost is an empty-text Quote pointing at the original.
-- Idempotent.

ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "replyToId" INTEGER;
ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "repostOfId" INTEGER;

-- Striking a parent orphans replies (they survive); striking an original
-- takes its reposts with it.
DO $$ BEGIN
  ALTER TABLE "Quote" ADD CONSTRAINT "Quote_replyToId_fkey"
    FOREIGN KEY ("replyToId") REFERENCES "Quote"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Quote" ADD CONSTRAINT "Quote_repostOfId_fkey"
    FOREIGN KEY ("repostOfId") REFERENCES "Quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "Quote_replyToId_idx" ON "Quote"("replyToId");
CREATE INDEX IF NOT EXISTS "Quote_repostOfId_idx" ON "Quote"("repostOfId");

-- One repost per member per original (NULLs stay distinct for normal posts).
CREATE UNIQUE INDEX IF NOT EXISTS "Quote_userId_repostOfId_key" ON "Quote"("userId", "repostOfId");
