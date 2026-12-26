ALTER TABLE "InterviewProfile"
ADD COLUMN "makerHandle" TEXT;

CREATE INDEX "InterviewProfile_makerHandle_status_idx" ON "InterviewProfile"("makerHandle", "status");
