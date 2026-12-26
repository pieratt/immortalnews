ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "sourcePlatform" TEXT;
ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "sourceHandle" TEXT;
ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "sourceDisplay" TEXT;
ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "sourceHref" TEXT;
ALTER TABLE "Image" ADD COLUMN IF NOT EXISTS "sourcePath" TEXT;

CREATE INDEX IF NOT EXISTS "Image_userId_sourcePlatform_sourceHandle_idx"
  ON "Image"("userId", "sourcePlatform", "sourceHandle");

CREATE INDEX IF NOT EXISTS "Image_sourceHref_idx"
  ON "Image"("sourceHref");
