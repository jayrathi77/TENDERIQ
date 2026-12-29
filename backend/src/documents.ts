import { publish } from "./live.js";
import multer from "multer";
import { createHash } from "node:crypto";
import { z } from "zod";
import { api, db, ok, fail, id, owner } from "./api.js";
import { files } from "./storage.js";
export async function python(path: string, body: Buffer | object) {
  const binary = Buffer.isBuffer(body);
  const r = await fetch(new URL(path, process.env.AI_URL), {
    method: "POST",
    headers: {
      "Content-Type": binary ? "application/pdf" : "application/json",
    },
    body: binary ? new Uint8Array(body) : JSON.stringify(body),
    signal: AbortSignal.timeout(240000),
  });
  const result = await r.json();
  if (!r.ok) fail(422, result.error || "Processing failed");
  return result.data;
}
export const documentFor = (ownerId: string, tenderId: string) =>
  db.document.findFirstOrThrow({ where: { ownerId, tenderId: id(tenderId) } });
const upload = multer({
  limits: { fileSize: 15 * 1024 * 1024, files: 5, fields: 2 },
});
api.post("/tenders", upload.array("pdf", 5), async (q, r) => {
  const uploads = q.files as Express.Multer.File[] | undefined;
  if (
    !uploads?.length ||
    uploads.reduce((sum, f) => sum + f.size, 0) > 15 * 1024 * 1024 ||
    uploads.some(
      (f) =>
        f.mimetype !== "application/pdf" ||
        !f.originalname.toLowerCase().endsWith(".pdf") ||
        f.buffer.subarray(0, 5).toString() !== "%PDF-",
    )
  )
    return fail(400, "Choose up to five PDFs under 15 MB combined");
  const f = uploads[0],
    ownerId = owner(r);
  let raw: Buffer = f.buffer;
  let sources: { name: string; start: number; end: number }[] | undefined;
  if (uploads.length > 1) {
    const packet = z
      .object({
        pdf: z.string(),
        sizes: z.array(z.number().int().positive()).length(uploads.length),
      })
      .parse(
        await python(
          "/packet",
          uploads.map((x) => x.buffer.toString("base64")),
        ),
      );
    raw = Buffer.from(packet.pdf, "base64");
    let offset = 0;
    sources = uploads.map((file, i) => ({
      name: file.originalname.slice(0, 200),
      start: offset + 1,
      end: (offset += packet.sizes[i]),
    }));
  }
  const fileHash = createHash("sha256").update(raw).digest("hex");
  const storageKey = await files.save(raw);
  try {
    const t = await db.tender.create({
      data: {
        ownerId,
        title: f.originalname.slice(0, 200),
        documents: { create: { fileHash, storageKey, sources } },
      },
    });
    ok(r.status(202), t);
  } catch (e) {
    await files.remove(storageKey);
    throw e;
  }
});
api.get("/tenders", async (_q, r) =>
  ok(
    r,
    await db.tender.findMany({
      where: { ownerId: owner(r) },
      orderBy: { createdAt: "desc" },
      include: {
        bookmarks: true,
        documents: { select: { status: true, error: true } },
      },
    }),
  ),
);
api.get("/tenders/:id", async (q, r) => {
  const { storageKey, fileHash, ...d } = await documentFor(
    owner(r),
    q.params.id,
  );
  ok(r, {
    ...d,
    title: (await db.tender.findUniqueOrThrow({ where: { id: d.tenderId } }))
      .title,
  });
});
api.get("/tenders/:id/pdf", async (q, r) => {
  const d = await documentFor(owner(r), q.params.id);
  if (d.status !== "READY") fail(409, "Processing incomplete");
  r.set({
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "frame-ancestors 'self'; object-src 'self'",
  })
    .type("pdf")
    .send(await files.read(d.storageKey));
});
api.post("/tenders/:id/retry", async (q, r) =>
  ok(
    r,
    await db.document.updateMany({
      where: { ownerId: owner(r), tenderId: id(q.params.id), status: "FAILED" },
      data: { status: "UPLOADED", error: null },
    }),
  ),
);
api.post("/tenders/:id/bookmark", async (q, r) => {
  const { ownerId, tenderId } = await documentFor(owner(r), q.params.id);
  if (!(await db.bookmark.deleteMany({ where: { ownerId, tenderId } })).count)
    await db.bookmark.create({ data: { ownerId, tenderId } });
  ok(r, true);
});
api.delete("/tenders/:id", async (q, r) => {
  const d = await documentFor(owner(r), q.params.id);

  await db.tender.delete({ where: { id: d.tenderId, ownerId: d.ownerId } });
  ok(r, true);
});
const parsed = z.object({
  pages: z.array(z.string()),
  chunks: z
    .array(
      z.object({
        page: z.number().int().positive(),
        content: z.string().min(1),
        tokenCount: z.number().optional(),
        clause: z.string().nullish(),
        modelVersion: z.string().optional(),
      }),
    )
    .min(1),
});
export async function processOne() {
  const d = await db.document.findFirst({
    where: { status: "UPLOADED" },
    orderBy: { createdAt: "asc" },
  });
  if (
    !d ||
    !(
      await db.document.updateMany({
        where: { id: d.id, status: "UPLOADED" },
        data: { status: "PROCESSING" },
      })
    ).count
  )
    return;
  try {
    publish(d.ownerId);
    const { pages, chunks } = parsed.parse(
      await python("/process", await files.read(d.storageKey)),
    );
    await db.$transaction(
      async (tx) => {
        for (let i = 0; i < chunks.length; i += 300)
          await tx.documentChunk.createMany({
            data: chunks.slice(i, i + 300).map((x, j) => ({
              ...x,
              position: i + j,
              ownerId: d.ownerId,
              tenderId: d.tenderId,
              documentId: d.id,
            })),
          });
        await tx.document.update({
          where: { id: d.id },
          data: { pages, status: "READY" },
        });
      },
      { timeout: 60000 },
    );
  } catch (e) {
    await db.document.updateMany({
      where: { id: d.id },
      data: {
        status: "FAILED",
        error:
          e instanceof Error && "public" in e
            ? e.message
            : "Processing unavailable. Check AI service and retry.",
      },
    });
  } finally {
    publish(d.ownerId);
  }
}
export async function cleanupFiles() {
  const pending = await db.$queryRaw<
    { storageKey: string }[]
  >`SELECT "storageKey" FROM "FileCleanup" WHERE "nextAttempt" <= now() ORDER BY "nextAttempt" LIMIT 20`;
  for (const { storageKey } of pending) {
    try {
      await files.remove(storageKey);
      await db.$executeRaw`DELETE FROM "FileCleanup" WHERE "storageKey" = ${storageKey}`;
    } catch {
      await db.$executeRaw`UPDATE "FileCleanup" SET "nextAttempt" = now() + interval '1 minute' WHERE "storageKey" = ${storageKey}`;
    }
  }
}
export async function worker() {
  await db.document.updateMany({
    where: { status: "PROCESSING" },
    data: { status: "UPLOADED" },
  });
  async function tick() {
    try {
      await processOne();
      await cleanupFiles();
    } catch {
      console.error("Queue unavailable");
    } finally {
      setTimeout(tick, 1500);
    }
  }
  await tick();
}
