ALTER TABLE "InterviewProfile"
ADD COLUMN "makerNumber" INTEGER;

WITH makers AS (
  SELECT
    email,
    DENSE_RANK() OVER (ORDER BY MIN("createdAt"), MIN(id)) AS "makerNumber"
  FROM "InterviewProfile"
  GROUP BY email
)
UPDATE "InterviewProfile" profile
SET "makerNumber" = makers."makerNumber"
FROM makers
WHERE profile.email = makers.email
  AND profile."makerNumber" IS NULL;

CREATE INDEX "InterviewProfile_makerNumber_status_idx" ON "InterviewProfile"("makerNumber", "status");
