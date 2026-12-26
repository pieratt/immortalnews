-- CreateTable
CREATE TABLE "Potluck" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'books',
    "userId" TEXT,
    "rootPostId" TEXT,
    "rootHandle" TEXT,
    "rootName" TEXT,
    "rootAvatar" TEXT,
    "rootText" TEXT,
    "rootPostedAt" TIMESTAMP(3),
    "newestPostId" TEXT,
    "syncedAt" TIMESTAMP(3),
    "syncState" TEXT,
    "readKeys" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Potluck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PotluckPost" (
    "id" TEXT NOT NULL,
    "potluckId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorId" TEXT,
    "handle" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "avatar" TEXT,
    "text" TEXT NOT NULL,
    "media" JSONB,
    "replyToId" TEXT,
    "postedAt" TIMESTAMP(3) NOT NULL,
    "items" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PotluckPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Potluck_slug_key" ON "Potluck"("slug");

-- CreateIndex
CREATE INDEX "Potluck_userId_idx" ON "Potluck"("userId");

-- CreateIndex
CREATE INDEX "PotluckPost_potluckId_postedAt_idx" ON "PotluckPost"("potluckId", "postedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PotluckPost_potluckId_postId_key" ON "PotluckPost"("potluckId", "postId");

-- AddForeignKey
ALTER TABLE "PotluckPost" ADD CONSTRAINT "PotluckPost_potluckId_fkey" FOREIGN KEY ("potluckId") REFERENCES "Potluck"("id") ON DELETE CASCADE ON UPDATE CASCADE;

