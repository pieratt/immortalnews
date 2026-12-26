-- Per-desk arrangement on a member's own grids. Latest / All keep createdAt.
ALTER TABLE "Quote"
  ADD COLUMN IF NOT EXISTS "gridAt" JSONB;
