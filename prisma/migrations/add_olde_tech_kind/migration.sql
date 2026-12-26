-- Category override for Olde Tech entries: "words" | "images" | "video" | "music".
-- Null means auto: pictures file as Images, links sniff by URL, the rest is Words.
ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "kind" TEXT;
