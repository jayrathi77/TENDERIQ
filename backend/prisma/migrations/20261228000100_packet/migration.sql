ALTER TABLE "Document" ADD COLUMN "sources" JSONB;
ALTER TABLE "DocumentChunk" ADD COLUMN "tokenCount" INTEGER, ADD COLUMN "clause" TEXT, ADD COLUMN "modelVersion" TEXT;
