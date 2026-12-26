ALTER TABLE "UserCluster"
  ADD COLUMN IF NOT EXISTS "reviewCategory" TEXT;

CREATE INDEX IF NOT EXISTS "UserCluster_userId_reviewCategory_idx"
  ON "UserCluster"("userId", "reviewCategory");
