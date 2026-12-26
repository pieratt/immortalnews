-- Share links are invitations with no email until the guest claims one.
ALTER TABLE "Invitation" ALTER COLUMN "email" DROP NOT NULL;
