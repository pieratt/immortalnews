CREATE TABLE IF NOT EXISTS "ForumBanner" (
  "id" SERIAL PRIMARY KEY,
  "url" TEXT NOT NULL,
  "userProfileId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ForumBanner_userProfileId_fkey"
    FOREIGN KEY ("userProfileId") REFERENCES "UserProfile"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "ForumBanner_createdAt_idx" ON "ForumBanner"("createdAt");
CREATE INDEX IF NOT EXISTS "ForumBanner_userProfileId_idx" ON "ForumBanner"("userProfileId");
