import { z } from "zod";
import { api, db, id, owner, ok, fail } from "./api.js";
const name = z.string().trim().min(1).max(160);
const number = z.coerce.number().int().min(0).max(1000000).nullable();
const flag = z.boolean().nullable();
const schema = z.object({
  name,
  industry: name,
  location: name.nullable(),
  financialYear: name.nullable(),
  turnover: z
    .string()
    .regex(/^\d{1,16}(\.\d{1,2})?$/, "Enter turnover in INR")
    .nullable(),
  established: z
    .number()
    .int()
    .min(1800)
    .max(new Date().getFullYear())
    .nullable(),
  experience: number,
  completed: number,
  gst: flag,
  pan: flag,
  msme: flag,
  certifications: z.array(name),
  projects: z.array(
    z.object({
      title: name,
      completedAt: z.coerce.date(),
      value: z
        .string()
        .regex(/^\d{1,16}(\.\d{1,2})?$/)
        .nullable(),
    }),
  ),
});
const include = { certifications: true, projectHistories: true };
export const companies = (ownerId: string) =>
  db.company.findMany({
    where: { ownerId },
    include,
    orderBy: { createdAt: "asc" },
  });
api.get("/companies", async (_q, r) => ok(r, await companies(owner(r))));
api.post(["/companies", "/companies/:id"], async (q, r) => {
  const ownerId = owner(r);
  const { certifications, projects, ...fields } = schema.parse(q.body);
  const children = {
    certifications: { create: certifications.map((name) => ({ name })) },
    projectHistories: { create: projects },
  };
  const data = { ...fields, ...children };
  if (!q.params.id)
    return ok(
      r,
      await db.company.create({ data: { ...data, ownerId }, include }),
    );
  const companyId = id(q.params.id);
  ok(
    r,
    await db.$transaction(async (tx) => {
      await tx.certification.deleteMany({ where: { ownerId, companyId } });
      await tx.projectHistory.deleteMany({ where: { ownerId, companyId } });
      await tx.eligibilityResult.deleteMany({ where: { ownerId, companyId } });
      return tx.company.update({
        where: { ownerId_id: { ownerId, id: companyId } },
        data,
        include,
      });
    }),
  );
});
api.delete("/companies/:id", async (q, r) => {
  if (
    !(
      await db.company.deleteMany({
        where: { ownerId: owner(r), id: id(q.params.id) },
      })
    ).count
  )
    fail(404, "Company not found");
  ok(r, true);
});
