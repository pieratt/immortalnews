-- Public interest form: name + email required, X and site optional.
-- WaitlistEntry may already exist from an earlier db push — create if needed,
-- then add the profile columns.

CREATE TABLE IF NOT EXISTS "WaitlistEntry" (
  "id" SERIAL NOT NULL,
  "name" TEXT NOT NULL DEFAULT '',
  "email" TEXT NOT NULL,
  "xHandle" TEXT,
  "website" TEXT,
  "note" TEXT,
  "responses" JSONB,
  "referredByUserId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'waiting',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WaitlistEntry_email_key" ON "WaitlistEntry"("email");
CREATE INDEX IF NOT EXISTS "WaitlistEntry_status_idx" ON "WaitlistEntry"("status");

ALTER TABLE "WaitlistEntry" ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "WaitlistEntry" ADD COLUMN IF NOT EXISTS "xHandle" TEXT;
ALTER TABLE "WaitlistEntry" ADD COLUMN IF NOT EXISTS "website" TEXT;
