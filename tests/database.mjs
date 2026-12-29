import { openDatabase } from "../scripts/open-db.mjs";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = await mkdtemp(join(tmpdir(), "tenderiq-test-"));
let db = await openDatabase(dir);
try {
  const [u, v, t, s, d, c, h, m] = Array.from({ length: 8 }, () =>
    crypto.randomUUID(),
  );
  await db.exec(`
INSERT INTO "User"(id,email) VALUES ('${u}','a@example.invalid'),('${v}','b@example.invalid');
INSERT INTO "Tender"(id,"ownerId",title) VALUES ('${t}','${u}','A'),('${s}','${u}','B');
INSERT INTO "Document"(id,"ownerId","tenderId","storageKey","fileHash") VALUES ('${d}','${u}','${t}','sample','sample');
INSERT INTO "DocumentChunk"(id,"ownerId","tenderId","documentId",page,position,content,embedding) VALUES ('${c}','${u}','${t}','${d}',1,0,'sample',array_fill(1::real,ARRAY[384])::vector);
INSERT INTO "ChatSession"(id,"ownerId","tenderId",title) VALUES ('${h}','${u}','${s}','chat');
INSERT INTO "ChatMessage"(id,"ownerId","tenderId","chatSessionId",role,content) VALUES ('${m}','${u}','${s}','${h}','user','question');`);
  await db.close();
  db = await openDatabase(dir);
  assert.equal(
    (await db.query('SELECT title FROM "Tender" WHERE id=$1', [t])).rows[0]
      .title,
    "A",
  );
  assert.equal(
    (await db.query('SELECT vector_dims(embedding) AS n FROM "DocumentChunk"'))
      .rows[0].n,
    384,
  );
  await assert.rejects(
    db.exec(
      `INSERT INTO "Bookmark"(id,"ownerId","tenderId") VALUES(gen_random_uuid(),'${v}','${t}')`,
    ),
    { code: "23503" },
  );
  await assert.rejects(
    db.exec(
      `INSERT INTO "Citation"(id,"ownerId","tenderId","messageId","chunkId") VALUES(gen_random_uuid(),'${u}','${s}','${m}','${c}')`,
    ),
    { code: "23503" },
  );
  await db.exec(`DELETE FROM "Tender" WHERE id='${t}'`);
  assert.equal(
    (await db.query('SELECT * FROM "DocumentChunk"')).rows.length,
    0,
  );
  console.log(
    "Restart, migrations, vector, ownership, citations and cascade passed",
  );
} finally {
  await db.close();
  await rm(dir, { recursive: true, force: true });
}
