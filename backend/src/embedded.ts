import { db, fail } from "./api.js";
import { python } from "./documents.js";
import { z } from "zod";
// Embedded PGlite allows a single client. Keep its SQL on the API connection.
export async function embeddedSearch(
  owner: string,
  tender: string,
  question: string,
  k: number,
  external = false,
) {
  const rows = await db.$queryRaw<
    { id: string; content: string }[]
  >`SELECT id,content FROM "DocumentChunk" WHERE "ownerId"=${owner}::uuid AND "tenderId"=${tender}::uuid AND embedding IS NULL ORDER BY position`;
  async function vectors(texts: string[]) {
    const result = z
      .array(z.array(z.number()).length(384))
      .parse(await python("/vectors", { texts }));
    if (result.length !== texts.length) fail(502, "Incomplete embedding batch");
    return result.map((v) => JSON.stringify(v));
  }
  for (let i = 0; i < rows.length; i += 32) {
    const batch = rows.slice(i, i + 32);
    const values = await vectors(batch.map((x) => x.content));
    for (const [j, row] of batch.entries())
      await db.$executeRaw`UPDATE "DocumentChunk" SET embedding=${values[j]}::vector,"updatedAt"=now() WHERE id=${row.id}::uuid AND "ownerId"=${owner}::uuid AND "tenderId"=${tender}::uuid`;
  }
  const [v] = await vectors([question]);
  const hits =
    await db.$queryRaw`SELECT id,page,content AS excerpt FROM "DocumentChunk" WHERE "ownerId"=${owner}::uuid AND "tenderId"=${tender}::uuid AND embedding IS NOT NULL ORDER BY embedding <=> ${v}::vector,position`;
  return python("/answer", { question, hits, k, external });
}
