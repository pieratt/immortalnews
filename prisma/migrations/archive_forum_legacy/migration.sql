-- Soft-archive WVRLD-era fffforum threads. Rows stay; live board only reads kind = 'forum'.
UPDATE "Post"
SET kind = 'forum_legacy'
WHERE kind = 'forum';

-- Fresh headline history for the new board.
DELETE FROM "ForumBanner";
