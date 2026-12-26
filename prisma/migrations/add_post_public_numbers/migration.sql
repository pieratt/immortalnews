ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "publicNumber" INTEGER;

WITH numbered AS (
  SELECT
    id,
    (
      COALESCE((SELECT MAX("publicNumber") FROM "Post"), 0)
      + ROW_NUMBER() OVER (ORDER BY "createdAt" ASC, id ASC)
    )::integer AS "publicNumber"
  FROM "Post"
  WHERE
    kind = 'forum'
    AND visibility = 'public'
    AND "parentPostId" IS NULL
    AND "urlId" IS NULL
    AND "publicNumber" IS NULL
)
UPDATE "Post"
SET "publicNumber" = numbered."publicNumber"
FROM numbered
WHERE "Post".id = numbered.id;

CREATE UNIQUE INDEX IF NOT EXISTS "Post_publicNumber_key" ON "Post"("publicNumber");
