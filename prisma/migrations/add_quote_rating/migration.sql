-- The poster's own 1–5 star rating. Null until they choose one.
ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "rating" INTEGER;
