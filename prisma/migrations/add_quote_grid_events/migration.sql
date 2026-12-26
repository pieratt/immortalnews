-- Folder rearranging on a member's grid, grouped into bursts for Latest.
CREATE TABLE IF NOT EXISTS "QuoteGridEvent" (
  "id" SERIAL PRIMARY KEY,
  "userProfileId" INTEGER NOT NULL REFERENCES "UserProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "desk" TEXT NOT NULL,
  "quoteIds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "startTopId" INTEGER,
  "topQuoteId" INTEGER,
  "moves" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE INDEX IF NOT EXISTS "QuoteGridEvent_updatedAt_idx" ON "QuoteGridEvent"("updatedAt");
CREATE INDEX IF NOT EXISTS "QuoteGridEvent_userProfileId_desk_updatedAt_idx"
  ON "QuoteGridEvent"("userProfileId", "desk", "updatedAt");
