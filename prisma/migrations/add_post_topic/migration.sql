ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "topic" TEXT;

CREATE INDEX IF NOT EXISTS "Post_kind_topic_idx" ON "Post"("kind", "topic");
