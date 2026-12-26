-- Source profile media: a banner plus an imageHistory bag (avatars and
-- banners with crops), matching UserProfile so members can dress a source.
-- Idempotent.

ALTER TABLE "QuoteAuthor" ADD COLUMN IF NOT EXISTS "headerUrl" TEXT;
ALTER TABLE "QuoteAuthor" ADD COLUMN IF NOT EXISTS "imageHistory" JSONB;
