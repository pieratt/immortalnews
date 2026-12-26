-- Per-post picture layout. Null means the default natural-ratio masonry
-- pile; the queue can pin 'square' / 'stack' / 'seamless' / 'small' / 'strip'.
ALTER TABLE "Quote"
  ADD COLUMN IF NOT EXISTS "pictureLayout" TEXT;
