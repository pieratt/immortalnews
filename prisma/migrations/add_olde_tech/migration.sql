-- Olde Tech: quotes app ("twitter for other people's thoughts").
-- QuoteAuthor / QuoteWork are shared site-wide; Quote belongs to a member.

CREATE TABLE IF NOT EXISTS "QuoteAuthor" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuoteAuthor_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "QuoteAuthor_slug_key" ON "QuoteAuthor"("slug");
CREATE INDEX IF NOT EXISTS "QuoteAuthor_name_idx" ON "QuoteAuthor"("name");

CREATE TABLE IF NOT EXISTS "QuoteWork" (
    "id" SERIAL NOT NULL,
    "authorId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" TEXT,
    "year" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuoteWork_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "QuoteWork_authorId_slug_key" ON "QuoteWork"("authorId", "slug");
CREATE INDEX IF NOT EXISTS "QuoteWork_slug_idx" ON "QuoteWork"("slug");

CREATE TABLE IF NOT EXISTS "Quote" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "userProfileId" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "citation" TEXT,
    "authorId" INTEGER,
    "workId" INTEGER,
    "visibility" TEXT NOT NULL DEFAULT 'public',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Quote_userProfileId_createdAt_idx" ON "Quote"("userProfileId", "createdAt");
CREATE INDEX IF NOT EXISTS "Quote_authorId_createdAt_idx" ON "Quote"("authorId", "createdAt");
CREATE INDEX IF NOT EXISTS "Quote_workId_createdAt_idx" ON "Quote"("workId", "createdAt");
CREATE INDEX IF NOT EXISTS "Quote_visibility_createdAt_idx" ON "Quote"("visibility", "createdAt");

CREATE TABLE IF NOT EXISTS "QuoteLike" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "quoteId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuoteLike_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "QuoteLike_userId_quoteId_key" ON "QuoteLike"("userId", "quoteId");
CREATE INDEX IF NOT EXISTS "QuoteLike_quoteId_idx" ON "QuoteLike"("quoteId");

DO $$ BEGIN
  ALTER TABLE "QuoteWork" ADD CONSTRAINT "QuoteWork_authorId_fkey"
    FOREIGN KEY ("authorId") REFERENCES "QuoteAuthor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Quote" ADD CONSTRAINT "Quote_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Quote" ADD CONSTRAINT "Quote_userProfileId_fkey"
    FOREIGN KEY ("userProfileId") REFERENCES "UserProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Quote" ADD CONSTRAINT "Quote_authorId_fkey"
    FOREIGN KEY ("authorId") REFERENCES "QuoteAuthor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Quote" ADD CONSTRAINT "Quote_workId_fkey"
    FOREIGN KEY ("workId") REFERENCES "QuoteWork"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "QuoteLike" ADD CONSTRAINT "QuoteLike_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "QuoteLike" ADD CONSTRAINT "QuoteLike_quoteId_fkey"
    FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
