CREATE TABLE IF NOT EXISTS "Tag" (
  "id" SERIAL PRIMARY KEY,
  "slug" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "Tag_slug_key" ON "Tag"("slug");
CREATE INDEX IF NOT EXISTS "Tag_category_sortOrder_idx" ON "Tag"("category", "sortOrder");

CREATE TABLE IF NOT EXISTS "TagAlias" (
  "id" SERIAL PRIMARY KEY,
  "alias" TEXT NOT NULL,
  "tagId" INTEGER NOT NULL REFERENCES "Tag"("id") ON DELETE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "TagAlias_alias_key" ON "TagAlias"("alias");

CREATE TABLE IF NOT EXISTS "URLTag" (
  "id" SERIAL PRIMARY KEY,
  "urlId" INTEGER NOT NULL REFERENCES "URL"("id") ON DELETE CASCADE,
  "tagId" INTEGER NOT NULL REFERENCES "Tag"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "URLTag_urlId_tagId_key" ON "URLTag"("urlId", "tagId");
CREATE INDEX IF NOT EXISTS "URLTag_urlId_idx" ON "URLTag"("urlId");
CREATE INDEX IF NOT EXISTS "URLTag_tagId_idx" ON "URLTag"("tagId");

CREATE TABLE IF NOT EXISTS "PostTag" (
  "id" SERIAL PRIMARY KEY,
  "postId" INTEGER NOT NULL REFERENCES "Post"("id") ON DELETE CASCADE,
  "tagId" INTEGER NOT NULL REFERENCES "Tag"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "PostTag_postId_tagId_key" ON "PostTag"("postId", "tagId");
CREATE INDEX IF NOT EXISTS "PostTag_postId_idx" ON "PostTag"("postId");
CREATE INDEX IF NOT EXISTS "PostTag_tagId_idx" ON "PostTag"("tagId");

INSERT INTO "Tag" ("slug", "label", "category", "enabled", "sortOrder", "updatedAt")
VALUES
  ('art', 'Art', 'NAV', true, 10, CURRENT_TIMESTAMP),
  ('mind', 'Mind', 'NAV', true, 20, CURRENT_TIMESTAMP),
  ('spirit', 'Spirit', 'NAV', true, 30, CURRENT_TIMESTAMP),
  ('bio', 'Bio', 'NAV', true, 40, CURRENT_TIMESTAMP),
  ('chaos', 'Chaos', 'NAV', true, 50, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO UPDATE
SET
  "label" = EXCLUDED."label",
  "category" = EXCLUDED."category",
  "enabled" = true,
  "sortOrder" = EXCLUDED."sortOrder",
  "updatedAt" = CURRENT_TIMESTAMP;
