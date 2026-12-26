-- Invitation quota: everyone starts at 0 ("no invitations at this time").
-- Credits are granted manually by SQL for now; spent on send.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "inviteCredits" INTEGER NOT NULL DEFAULT 0;

-- Durable inviter->invitee link, set when an invite is accepted, so the
-- who-invited-whom footprint survives later email changes.
ALTER TABLE "Invitation" ADD COLUMN IF NOT EXISTS "acceptedUserId" TEXT;
CREATE INDEX IF NOT EXISTS "Invitation_acceptedUserId_idx" ON "Invitation"("acceptedUserId");
