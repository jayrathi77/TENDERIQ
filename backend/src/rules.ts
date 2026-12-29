import { Prisma, type Company, type Certification } from "@prisma/client";
export function money(raw: string, unit = "") {
  const text = raw
    .toLowerCase()
    .replace(/^(?:inr|rs\.?|rupees|₹)\s*/, "")
    .trim();
  const m = text.match(
    /^((?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?)\s*(lakhs?|lacs?|crores?|cr)?$/,
  );
  if (!m) return null;
  function scale(s: string) {
    return /crore|\bcr\b/i.test(s)
      ? 10000000
      : /lakh|lac/i.test(s)
        ? 100000
        : 1;
  }
  if (
    unit &&
    !/^(?:(?:INR|Rs\.?|₹|Rupees)\s*)?(?:lakhs?|lacs?|crores?|cr)?$/i.test(
      unit.trim(),
    )
  )
    return null;
  if (m[2] && scale(unit) > 1 && scale(m[2]) !== scale(unit)) return null;
  return new Prisma.Decimal(m[1].replaceAll(",", "")).times(
    scale(m[2] || unit),
  );
}
export type Fact = {
  kind: string;
  value: string | null;
  unit: string | null;
  mandatory: boolean | null;
  conditional: boolean;
  reviewed: boolean;
};
type Profile = Company & {
  projectHistories?: { completedAt: Date; title: string }[];
  attachments?: { name: string; matchedPage: number | null }[];
  certifications: Certification[];
};
export function check(x: Fact, c: Profile, all: Fact[]) {
  const manual = "Needs Manual Review",
    missing = "Missing Company Information";
  if (!isCriterion(x)) return "Not Applicable";
  if (
    !x.reviewed ||
    x.conditional ||
    x.mandatory === null ||
    all.some((y) => y.kind === "exemption")
  )
    return manual;
  if (x.mandatory === false) return "Not Applicable";
  if (
    !x.value ||
    !x.value.trim() ||
    (!["document", "certification"].includes(x.kind) &&
      all.some((y) => y.kind === x.kind && y.value !== x.value))
  )
    return manual;
  const verdict = (v: boolean | null) =>
    v === null ? missing : v ? "Satisfied" : "Not Satisfied";
  switch (x.kind) {
    case "turnover": {
      const n = money(x.value, x.unit || "");
      if (!n || all.some((y) => y.kind === "averagePeriod")) return manual;
      return verdict(
        !c.turnover || !c.financialYear ? null : c.turnover.gte(n),
      );
    }
    case "experience":
    case "projects": {
      if (
        !/^\d+$/.test(x.value) ||
        (x.unit &&
          !(
            x.kind === "experience" ? /^years?$/i : /^(projects?|count)$/i
          ).test(x.unit))
      )
        return manual;
      if (x.kind === "projects" && c.projectHistories?.length) {
        const completed = new Set(
          c.projectHistories
            .filter((p) => p.completedAt <= new Date())
            .map((p) => p.title.trim().toLowerCase()),
        ).size;
        if (c.completed === null)
          return completed >= Number(x.value) ? verdict(true) : missing;
        if (completed > c.completed) return manual;
      }
      const actual = x.kind === "experience" ? c.experience : c.completed;
      return verdict(actual === null ? null : actual >= Number(x.value));
    }
    case "gst":
    case "msme":
      return /^(yes|required|true)$/i.test(x.value)
        ? verdict(c[x.kind])
        : manual;
    case "document": {
      const name = x.value.trim().toLowerCase();
      const file = c.attachments?.find((y) => y.name.toLowerCase() === name);
      if (file) return file.matchedPage ? verdict(true) : manual;
      const evidence = c.certifications.find(
        (y) =>
          y.name.trim().toLowerCase() === name &&
          (!y.expiresAt || y.expiresAt > new Date()),
      );
      if (evidence) return verdict(true);
      return missing;
    }
    case "certification":
      return c.certifications.length
        ? verdict(
            c.certifications.some(
              (y) =>
                y.name.toLowerCase() === x.value?.toLowerCase() &&
                (!y.expiresAt || y.expiresAt > new Date()),
            ),
          )
        : missing;

    default:
      return manual;
  }
}

type Criterion = { kind: string; eligibilityResults: { status: string }[] };
export function isCriterion(x: { kind: string }) {
  return ![
    "title",
    "reference",
    "issuer",
    "description",
    "estimatedValue",
    "emd",
    "fee",
    "deadline",
    "opening",
  ].includes(x.kind);
}
export function score(rows: Criterion[]) {
  const statuses = rows
    .filter(isCriterion)
    .map((x) => x.eligibilityResults[0]?.status)
    .filter((s) => s !== "Not Applicable");
  const total = statuses.length;
  const passed = statuses.filter((s) => s === "Satisfied").length;
  const failed = statuses.filter((s) => s === "Not Satisfied").length;
  const unresolved = total - passed - failed;
  const percent =
    total && statuses.every(Boolean)
      ? Math.floor((100 * passed) / total)
      : null;
  return { total, passed, failed, unresolved, percent };
}

export function recommend(
  rows: { kind: string; eligibilityResults: { status: string }[] }[],
  deadline: Date | null,
  incomplete: boolean,
) {
  const checks = rows.filter(isCriterion);
  const status = checks.map((x) => x.eligibilityResults[0]?.status);
  if (deadline && deadline.getTime() <= Date.now())
    return "Do not bid - confirmed deadline has passed.";
  if (status.includes("Not Satisfied"))
    return "Do not bid - mandatory criteria failed. Review failed checks below.";
  if (!checks.length || status.some((s) => !s))
    return "Pending - review requirements and analyze eligibility.";
  if (
    incomplete ||
    !status.includes("Satisfied") ||
    status.some((s) => s !== "Satisfied" && s !== "Not Applicable")
  )
    return incomplete
      ? "Hold - review unreadable pages or documents without extracted requirements."
      : "Hold - confirm missing evidence and unresolved requirements.";
  if (!deadline) return "Hold - confirm the submission deadline.";
  return "Consider bidding - recorded eligibility checks passed. Verify costs and original clauses before submitting.";
}
