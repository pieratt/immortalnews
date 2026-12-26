-- The poster's own words about the passage, split from the quote by intake.
ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "comment" TEXT;
