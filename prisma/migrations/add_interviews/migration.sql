CREATE TABLE "InterviewQuestion" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "helpText" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InterviewQuestion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InterviewProfile" (
    "id" SERIAL NOT NULL,
    "publicNumber" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "emailConfirmedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'published',
    "flagCount" INTEGER NOT NULL DEFAULT 0,
    "lastFlaggedAt" TIMESTAMP(3),
    "ipHash" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InterviewProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InterviewAnswer" (
    "id" SERIAL NOT NULL,
    "profileId" INTEGER NOT NULL,
    "questionKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "rawUrl" TEXT NOT NULL,
    "normalizedUrl" TEXT NOT NULL,
    "displayUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InterviewAnswer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InterviewEditToken" (
    "id" SERIAL NOT NULL,
    "profileId" INTEGER NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewEditToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InterviewFlag" (
    "id" SERIAL NOT NULL,
    "profileId" INTEGER,
    "questionKey" TEXT,
    "ipHash" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewFlag_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InterviewQuestion_key_key" ON "InterviewQuestion"("key");
CREATE INDEX "InterviewQuestion_active_sortOrder_idx" ON "InterviewQuestion"("active", "sortOrder");

CREATE UNIQUE INDEX "InterviewProfile_publicNumber_key" ON "InterviewProfile"("publicNumber");
CREATE UNIQUE INDEX "InterviewProfile_email_key" ON "InterviewProfile"("email");
CREATE INDEX "InterviewProfile_status_publicNumber_idx" ON "InterviewProfile"("status", "publicNumber");
CREATE INDEX "InterviewProfile_email_idx" ON "InterviewProfile"("email");
CREATE INDEX "InterviewProfile_emailConfirmedAt_idx" ON "InterviewProfile"("emailConfirmedAt");
CREATE INDEX "InterviewProfile_flagCount_idx" ON "InterviewProfile"("flagCount");

CREATE UNIQUE INDEX "InterviewAnswer_profileId_normalizedUrl_key" ON "InterviewAnswer"("profileId", "normalizedUrl");
CREATE UNIQUE INDEX "InterviewAnswer_profileId_questionKey_position_key" ON "InterviewAnswer"("profileId", "questionKey", "position");
CREATE INDEX "InterviewAnswer_questionKey_position_idx" ON "InterviewAnswer"("questionKey", "position");
CREATE INDEX "InterviewAnswer_normalizedUrl_idx" ON "InterviewAnswer"("normalizedUrl");

CREATE UNIQUE INDEX "InterviewEditToken_tokenHash_key" ON "InterviewEditToken"("tokenHash");
CREATE INDEX "InterviewEditToken_profileId_expiresAt_idx" ON "InterviewEditToken"("profileId", "expiresAt");

CREATE INDEX "InterviewFlag_profileId_createdAt_idx" ON "InterviewFlag"("profileId", "createdAt");
CREATE INDEX "InterviewFlag_questionKey_createdAt_idx" ON "InterviewFlag"("questionKey", "createdAt");
CREATE INDEX "InterviewFlag_ipHash_createdAt_idx" ON "InterviewFlag"("ipHash", "createdAt");

ALTER TABLE "InterviewAnswer" ADD CONSTRAINT "InterviewAnswer_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "InterviewProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InterviewAnswer" ADD CONSTRAINT "InterviewAnswer_questionKey_fkey" FOREIGN KEY ("questionKey") REFERENCES "InterviewQuestion"("key") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InterviewEditToken" ADD CONSTRAINT "InterviewEditToken_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "InterviewProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InterviewFlag" ADD CONSTRAINT "InterviewFlag_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "InterviewProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
