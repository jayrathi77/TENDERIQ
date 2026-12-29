import { db } from "./api.js";
import { z } from "zod";
const password = z
  .string()
  .regex(/^[A-Za-z0-9]{32,128}$/)
  .parse(process.env.AI_PASSWORD);
try {
  await db.$executeRawUnsafe(
    `DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='tender_reader') THEN CREATE ROLE tender_reader LOGIN; END IF; END $$`,
  );
  await db.$executeRawUnsafe(`ALTER ROLE tender_reader PASSWORD '${password}'`);
  await db.$executeRawUnsafe(
    'GRANT SELECT (id,content,page,position,embedding,"ownerId","tenderId"), UPDATE (embedding,"updatedAt") ON "DocumentChunk" TO tender_reader',
  );
} finally {
  await db.$disconnect();
}
