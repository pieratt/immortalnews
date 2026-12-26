DELETE FROM "InterviewAnswer"
WHERE "profileId" IN (SELECT id FROM "InterviewProfile" WHERE "publicNumber" = 1);

DELETE FROM "InterviewEditToken"
WHERE "profileId" IN (SELECT id FROM "InterviewProfile" WHERE "publicNumber" = 1);

DELETE FROM "InterviewFlag"
WHERE "profileId" IN (SELECT id FROM "InterviewProfile" WHERE "publicNumber" = 1);

DELETE FROM "InterviewProfile"
WHERE "publicNumber" = 1;
