-- Cell number that may text links into this account.
-- `phone` is set only after the confirmation code matches.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phone" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phonePending" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phoneCodeHash" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phoneCodeExpires" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phoneCodeSentAt" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "User_phone_key" ON "User"("phone");
