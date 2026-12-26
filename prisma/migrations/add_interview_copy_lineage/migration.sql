ALTER TABLE "InterviewProfile"
ADD COLUMN "copiedFromProfileId" INTEGER;

CREATE INDEX "InterviewProfile_copiedFromProfileId_idx" ON "InterviewProfile"("copiedFromProfileId");
