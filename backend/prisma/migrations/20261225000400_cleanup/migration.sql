CREATE TABLE "FileCleanup" (
  "storageKey" TEXT PRIMARY KEY,
  "nextAttempt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX "FileCleanup_nextAttempt_idx" ON "FileCleanup" ("nextAttempt");
CREATE FUNCTION queue_deleted_pdf() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "FileCleanup" ("storageKey") VALUES (OLD."storageKey") ON CONFLICT DO NOTHING;
  RETURN OLD;
END;
$$;
CREATE TRIGGER deleted_pdf AFTER DELETE ON "Document"
FOR EACH ROW EXECUTE FUNCTION queue_deleted_pdf();
