ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "originalImageUrl" TEXT;
ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "contentHash" TEXT;
ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "cacheStatus" TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "cacheError" TEXT;
ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "cachedAt" TIMESTAMP(3);

UPDATE "Image"
SET "originalImageUrl" = "imageUrl"
WHERE "originalImageUrl" IS NULL;

UPDATE "Image"
SET "cacheStatus" = CASE
  WHEN "imageUrl" LIKE 'https://res.cloudinary.com/%' THEN 'cached'
  ELSE "cacheStatus"
END,
"cachedAt" = CASE
  WHEN "imageUrl" LIKE 'https://res.cloudinary.com/%' AND "cachedAt" IS NULL THEN NOW()
  ELSE "cachedAt"
END;
