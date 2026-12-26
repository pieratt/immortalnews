-- Split human forum conversation from imported/library content.
--
-- `forum` posts are authored discussion threads/replies.
-- `library` posts are legacy URL-card rows created when imports were modeled
-- as feed posts. New bulk WVRLD capture data should live in URL/Image tables,
-- not in the forum feed.

ALTER TABLE "Post"
  ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'forum';

CREATE INDEX IF NOT EXISTS "Post_kind_idx" ON "Post"("kind");
CREATE INDEX IF NOT EXISTS "Post_kind_visibility_updatedAt_idx"
  ON "Post"("kind", "visibility", "updatedAt");

-- Backfill existing rows conservatively for the product split:
-- legacy rows belong to the app/library unless they are part of the
-- layout-classic seed forum threads. New rows created after this migration
-- keep the default/write-time value of `forum`.
UPDATE "Post"
SET "kind" = 'library';

WITH forum_roots AS (
  SELECT id
  FROM "Post"
  WHERE "parentPostId" IS NULL
    AND "rootPostId" IS NULL
    AND "comment" IN (
      'SVRF itself: docs, surfaces, and project context',
      'Ancient wisdom, theology, myth and strange cognition',
      'Minimal, distraction-free news sources',
      'Patterns, work, ritual and the best of everyday life',
      'Personal sites and projects from friends',
      'Curated art and history bots on X',
      'What are you building this week?',
      'What makes a corner of the internet feel beautiful?',
      'Show us your workbench: tools, tabs, sketches, half-built things',
      'How should membership and trust work on a smaller internet?'
    )
)
UPDATE "Post" p
SET "kind" = 'forum',
    "visibility" = 'public'
WHERE p.id IN (SELECT id FROM forum_roots)
   OR p."parentPostId" IN (SELECT id FROM forum_roots)
   OR p."rootPostId" IN (SELECT id FROM forum_roots);

