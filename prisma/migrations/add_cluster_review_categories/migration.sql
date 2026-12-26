ALTER TABLE "UserCluster"
  ADD COLUMN IF NOT EXISTS "reviewCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "UserCluster"
SET "reviewCategories" = ARRAY["reviewCategory"]
WHERE "reviewCategory" IS NOT NULL
  AND "reviewCategory" <> ''
  AND NOT ("reviewCategory" = ANY("reviewCategories"));
