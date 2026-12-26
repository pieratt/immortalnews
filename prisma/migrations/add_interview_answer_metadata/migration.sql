ALTER TABLE "InterviewAnswer"
ADD COLUMN "title" TEXT,
ADD COLUMN "siteName" TEXT,
ADD COLUMN "faviconUrl" TEXT,
ADD COLUMN "metadataStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN "metadataFetchedAt" TIMESTAMP(3);
