-- The live database already has these columns. Only the migration files lacked them.
-- AlterTable
ALTER TABLE "MosqueConfig"
  ADD COLUMN IF NOT EXISTS "calculation" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "offsets" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "landscape" JSONB NOT NULL DEFAULT '{}';
