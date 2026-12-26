-- Live master prompt overrides (Update master on production).
CREATE TABLE IF NOT EXISTS "ArtifactTypeMaster" (
    "type" TEXT NOT NULL,
    "promptMd" TEXT NOT NULL,
    "shellHtml" TEXT NOT NULL DEFAULT '',
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArtifactTypeMaster_pkey" PRIMARY KEY ("type")
);
