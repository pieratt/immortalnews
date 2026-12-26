-- Olde Tech: source imagery. Portraits for QuoteAuthor, covers for QuoteWork,
-- found by the image hunt (Wikipedia / OpenLibrary). Idempotent.

ALTER TABLE "QuoteAuthor" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
ALTER TABLE "QuoteWork" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
