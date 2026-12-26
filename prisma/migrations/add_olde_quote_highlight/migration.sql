-- Per-member passage highlighter. Null means the house default.
ALTER TABLE "UserProfile" ADD COLUMN IF NOT EXISTS "highlightBg" TEXT;
ALTER TABLE "UserProfile" ADD COLUMN IF NOT EXISTS "highlightInk" TEXT;
