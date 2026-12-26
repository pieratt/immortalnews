-- Olde Tech: picture entries. A Quote may carry a posted image (Cloudinary);
-- its text becomes an optional caption. Idempotent.

ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
