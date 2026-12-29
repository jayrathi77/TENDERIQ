import { z } from "zod";
import { api, db, fail, id, ok, owner } from "./api.js";
import { documentFor, python } from "./documents.js";
import { evidence } from "./evidence.js";
import { check } from "./rules.js";
const schema = z.object({
  kind: z.string().min(1).max(50),
  page: z.number().int().min(1),
  source: z.string().trim().min(1),
  value: z.string().nullable(),
  unit: z.string().nullable(),
  mandatory: z.boolean().nullable(),
  conditional: z.boolean(),
  reviewed: z.boolean().default(false),
});
const base = "/tenders/:id";
api.get(base + "/facts", async (q, r) =>
  ok(
    r,
    await db.tenderRequirement.findMany({
      where: { ownerId: owner(r), tenderId: id(q.params.id) },
      include: { eligibilityResults: true },
      orderBy: { page: "asc" },
    }),
  ),
);
api.post([base + "/facts", base + "/extract"], async (q, r) => {
  const d = await documentFor(owner(r), id(q.params.id));
  const pages = d.pages as string[];
  if (!pages) fail(409, "Wait for processing");
  const extracting = q.path.endsWith("/extract");
  const rows = schema
    .array()
    .min(1)
    .parse(extracting ? await python("/extract", { pages }) : q.body);
  const scope = { ownerId: d.ownerId, tenderId: d.tenderId, documentId: d.id };
  for (const row of rows)
    if (!pages[row.page - 1]?.includes(row.source))
      fail(400, "Source must match the selected page exactly");
  const date = rows.find(
    (x) => x.kind === "deadline" && x.reviewed && !x.conditional,
  )?.value;
  const deadline =
    date &&
    /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(date) &&
    Number.isFinite(Date.parse(date))
      ? new Date(date)
      : null;
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Tender" WHERE id = ${d.tenderId}::uuid FOR UPDATE`;
    if (
      extracting &&
      q.body?.onlyIfEmpty &&
      (await tx.tenderRequirement.count({ where: scope }))
    )
      return;
    await tx.tenderRequirement.deleteMany({ where: scope });
    await tx.tenderRequirement.createMany({
      data: rows.map(({ value, ...x }) => ({
        ...x,
        ...scope,
        ...(value === null ? {} : { value }),
      })),
    });
    await tx.tender.update({ where: { id: d.tenderId }, data: { deadline } });
  });
  ok(r, true);
});
api.post(base + "/evaluate", async (q, r) => {
  const scope = { ownerId: owner(r), tenderId: id(q.params.id) },
    companyId = id(q.body.companyId);
  const company = await db.company.findFirstOrThrow({
    where: { ownerId: scope.ownerId, id: companyId },
    include: { certifications: true, projectHistories: true },
  });
  const attachments = await evidence(scope.ownerId, companyId);
  const facts = await db.tenderRequirement.findMany({ where: scope });
  const rows = facts.map((f) => ({
    ...f,
    value: typeof f.value === "string" ? f.value : null,
  }));
  if (!rows.length) fail(400, "Add requirements first");
  const data = rows.map((x) => ({
    ...scope,
    companyId,
    requirementId: x.id,
    status: check(x, { ...company, attachments }, rows),
    reason: x.kind + " · page " + x.page,
  }));
  await db.$transaction([
    db.eligibilityResult.deleteMany({ where: { ...scope, companyId } }),
    db.eligibilityResult.createMany({ data }),
  ]);
  ok(r, data);
});
