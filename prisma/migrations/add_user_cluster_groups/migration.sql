-- Persist editorial headings over the generated visual clusters.
CREATE TABLE "UserClusterGroup" (
  "id" SERIAL NOT NULL,
  "userId" TEXT NOT NULL,
  "groupKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "clusterIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
  "size" INTEGER NOT NULL DEFAULT 0,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserClusterGroup_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserClusterGroup_userId_groupKey_key" ON "UserClusterGroup"("userId", "groupKey");
CREATE INDEX "UserClusterGroup_userId_generatedAt_idx" ON "UserClusterGroup"("userId", "generatedAt");

ALTER TABLE "UserClusterGroup"
  ADD CONSTRAINT "UserClusterGroup_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
