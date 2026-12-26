-- AlterTable
ALTER TABLE "Artifact" ADD COLUMN IF NOT EXISTS "cardSource" TEXT;
ALTER TABLE "Artifact" ADD COLUMN IF NOT EXISTS "cardPrompt" TEXT;
