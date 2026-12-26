-- Olde Tech: client submit tokens. The utility bar re-attaches to an
-- in-flight post after a reload, chase-deletes a stopped one, and retries
-- idempotently. Idempotent.

ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "clientToken" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Quote_clientToken_key" ON "Quote"("clientToken");
