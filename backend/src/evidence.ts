import { randomUUID } from "node:crypto";
import multer from "multer";
import { z } from "zod";
import { api, db, id, fail, owner, ok } from "./api.js";
import { python } from "./documents.js";
const url = "/companies/:id/evidence";
const upload = multer({
  limits: { fileSize: 5 * 1024 * 1024, fields: 1, files: 1 },
});
export const evidence = (user: string, company: string) =>
  db.$queryRaw<
    { id: string; name: string; matchedPage: number | null }[]
  >`SELECT id,name,"matchedPage" FROM "CompanyEvidence" WHERE "ownerId"=${user}::uuid AND "companyId"=${company}::uuid ORDER BY name`;
api.get(url, async (q, r) => ok(r, await evidence(owner(r), id(q.params.id))));
api.post(url, upload.single("pdf"), async (q, r) => {
  const user = owner(r),
    company = id(q.params.id),
    file = q.file;
  await db.company.findFirstOrThrow({ where: { id: company, ownerId: user } });
  if (
    !file ||
    file.mimetype !== "application/pdf" ||
    file.buffer.subarray(0, 5).toString() !== "%PDF-"
  )
    return fail(400, "Choose a PDF up to 5 MB");
  const name = z.string().trim().min(2).max(160).parse(q.body.name);
  const { pages } = z
    .object({ pages: z.array(z.string()) })
    .parse(await python("/process", file.buffer));
  const page =
    pages.findIndex((text) => text.toLowerCase().includes(name.toLowerCase())) +
    1;
  await db.$transaction([
    db.$executeRaw`INSERT INTO "CompanyEvidence" (id,"ownerId","companyId",name,content,"matchedPage") VALUES (${randomUUID()}::uuid,${user}::uuid,${company}::uuid,${name},${file.buffer},${page || null})`,
    db.eligibilityResult.deleteMany({
      where: { ownerId: user, companyId: company },
    }),
  ]);
  ok(r, true);
});
api.get(url + "/:file", async (q, r) => {
  const [row] = await db.$queryRaw<
    { content: Uint8Array }[]
  >`SELECT content FROM "CompanyEvidence" WHERE "ownerId"=${owner(r)}::uuid AND "companyId"=${id(q.params.id)}::uuid AND id=${id(q.params.file)}::uuid`;
  if (!row) return fail(404, "Document unavailable");
  r.set({
    "Content-Type": "application/pdf",
    "Cache-Control": "no-store",
    "Content-Disposition": "attachment; filename=company-evidence.pdf",
  }).send(Buffer.from(row.content));
});
api.delete(url + "/:file", async (q, r) => {
  const user = owner(r),
    company = id(q.params.id),
    file = id(q.params.file);
  await db.$transaction(async (tx) => {
    const count =
      await tx.$executeRaw`DELETE FROM "CompanyEvidence" WHERE "ownerId"=${user}::uuid AND "companyId"=${company}::uuid AND id=${file}::uuid`;
    if (!count) fail(404, "Document unavailable");
    await tx.eligibilityResult.deleteMany({
      where: { ownerId: user, companyId: company },
    });
  });
  ok(r, true);
});
