CREATE TABLE IF NOT EXISTS "TasteCard" (
  "id" SERIAL PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "imagePrompt" TEXT,
  "imageUrl" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "TasteCard_slug_key" ON "TasteCard"("slug");
CREATE INDEX IF NOT EXISTS "TasteCard_kind_active_idx" ON "TasteCard"("kind", "active");

CREATE TABLE IF NOT EXISTS "TastePlayer" (
  "id" TEXT PRIMARY KEY,
  "handle" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "TasteVote" (
  "id" SERIAL PRIMARY KEY,
  "playerId" TEXT NOT NULL REFERENCES "TastePlayer"("id") ON DELETE CASCADE,
  "contextId" INTEGER NOT NULL REFERENCES "TasteCard"("id") ON DELETE CASCADE,
  "choiceId" INTEGER NOT NULL REFERENCES "TasteCard"("id") ON DELETE CASCADE,
  "score" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "TasteVote_playerId_contextId_choiceId_key" ON "TasteVote"("playerId", "contextId", "choiceId");
CREATE INDEX IF NOT EXISTS "TasteVote_contextId_choiceId_idx" ON "TasteVote"("contextId", "choiceId");
CREATE INDEX IF NOT EXISTS "TasteVote_playerId_createdAt_idx" ON "TasteVote"("playerId", "createdAt");
