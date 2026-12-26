-- Add source field to URL table to track where URLs come from
-- "user" = normal user posts (default)
-- "queue" = twitter archive import (hidden from main queries)
-- "import" = bulk imports

-- Add the column with default value
ALTER TABLE "URL" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'user';

-- Create index for efficient filtering
CREATE INDEX "URL_source_idx" ON "URL"("source");

-- Update any existing URLs to have source="user"
UPDATE "URL" SET "source" = 'user' WHERE "source" IS NULL;
