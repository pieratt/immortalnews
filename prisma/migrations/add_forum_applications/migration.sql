-- Public applications for Ænternet membership.

CREATE TABLE IF NOT EXISTS "ForumApplication" (
  "id" SERIAL NOT NULL,
  "built" TEXT NOT NULL,
  "building" TEXT NOT NULL,
  "contact" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "ipHash" TEXT,
  "userAgent" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewerNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ForumApplication_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ForumApplication_status_createdAt_idx"
  ON "ForumApplication"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "ForumApplication_contact_idx"
  ON "ForumApplication"("contact");
