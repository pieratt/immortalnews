-- Olde Tech: link-list entries. A Quote may carry unfurled link metadata
-- (title, host, OG image) as JSON; leftover prose becomes the remark.
-- Idempotent.

ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "links" JSONB;
