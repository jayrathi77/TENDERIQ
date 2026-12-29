import { reviewRisks } from "./risks.js";
import { recommend, score, isCriterion } from "./rules.js";
import { evidence } from "./evidence.js";
import PDFDocument from "pdfkit";
import { api, db, ok, owner, id } from "./api.js";
api.get("/tenders/:id/risks", async (q, r) => {
  const docs = await db.document.findMany({
    where: { ownerId: owner(r), tenderId: id(q.params.id) },
    select: { pages: true },
  });
  ok(
    r,
    docs.flatMap((d) => reviewRisks(d.pages)),
  );
});
api.get("/overview", async (_q, r) => {
  const ownerId = owner(r);
  const incomplete = new Set(
    (
      await db.$queryRaw<
        { tenderId: string }[]
      >`SELECT DISTINCT "tenderId" FROM "Document" WHERE "ownerId"=${ownerId}::uuid AND (pages IS NULL OR pages='[]'::jsonb OR pages @> '[""]'::jsonb)`
    ).map((row) => row.tenderId),
  );
  const tenders = await db.tender.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      createdAt: true,
      deadline: true,
      bookmarks: { select: { id: true } },
      documents: {
        select: {
          status: true,
          tenderRequirements: {
            select: {
              kind: true,
              unit: true,
              value: true,
              eligibilityResults: { select: { status: true, companyId: true } },
            },
          },
        },
      },
    },
  });
  ok(
    r,
    tenders.map((t) => {
      const rows = t.documents.flatMap((x) => x.tenderRequirements);
      const criteria = rows.filter(isCriterion);
      const companyIds = new Set(
        criteria.flatMap((x) => x.eligibilityResults.map((y) => y.companyId)),
      );
      const scores = Object.fromEntries(
        [...companyIds].map((companyId) => [
          companyId,
          score(
            criteria.map((x) => ({
              ...x,
              eligibilityResults: x.eligibilityResults.filter(
                (y) => y.companyId === companyId,
              ),
            })),
          ),
        ]),
      );
      return {
        incomplete: incomplete.has(t.id),
        scores,
        id: t.id,
        title: t.title,
        date: t.createdAt,
        deadline: t.deadline,
        saved: !!t.bookmarks.length,
        status: t.documents[0]?.status,
        facts: rows.map((x) => [
          x.kind,
          [x.value, x.unit].filter(Boolean).join(" ") || "Unknown",
        ]),
        results: criteria.flatMap((x) =>
          x.eligibilityResults.map((y) => y.status),
        ),
      };
    }),
  );
});
api.get(
  [
    "/tenders/:id/report/:company",
    "/tenders/:id/decision/:company",
    "/tenders/:id/assessment/:company",
  ],
  async (q, r) => {
    const ownerId = owner(r),
      companyId = id(q.params.company);
    const company = await db.company.findFirstOrThrow({
      where: { ownerId, id: companyId },
      include: { certifications: true },
    });
    const t = await db.tender.findFirstOrThrow({
      where: { id: id(q.params.id), ownerId },
      include: {
        documents: {
          include: {
            tenderRequirements: {
              include: { eligibilityResults: { where: { companyId } } },
              orderBy: { page: "asc" },
            },
          },
        },
      },
    });
    const facts = t.documents.flatMap((d) => d.tenderRequirements);
    const statuses = facts.map(
      (x) => x.eligibilityResults[0]?.status || "Unchecked",
    );
    const risks = t.documents.flatMap((d) => reviewRisks(d.pages));
    const recommendation = recommend(
      facts,
      t.deadline,
      t.documents.some(
        (d) =>
          !Array.isArray(d.pages) ||
          !d.pages.length ||
          d.pages.some((p) => typeof p !== "string" || !p.trim()) ||
          !d.tenderRequirements.length,
      ),
    );
    const urgent =
      t.deadline && t.deadline.getTime() - Date.now() < 48 * 3600000;
    const decision =
      recommendation.startsWith("Consider") &&
      (urgent || risks.some((x) => x.severity === "High"))
        ? "Review before bidding - " +
          (urgent
            ? "less than 48 hours remain."
            : "check high severity clauses below.")
        : recommendation;
    const metrics = score(facts);
    if (q.path.includes("/assessment/")) return ok(r, { decision, ...metrics });
    if (q.path.includes("/decision/")) return ok(r, decision);
    r.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="TenderIQ-analysis.pdf"',
      "Cache-Control": "no-store",
    });
    const attachments = await evidence(ownerId, companyId);
    const pdf = new PDFDocument({ size: "A4", margin: 48 });
    pdf.pipe(r);
    let pageNo = 0;
    function pageHeader() {
      const y = pdf.y;
      pdf
        .fontSize(9)
        .fillColor("#486579")
        .text(
          "TenderIQ    /    Bid review                                      Page " +
            ++pageNo,
          48,
          23,
          { lineBreak: false },
        );
      pdf.x = 48;
      pdf.y = y;
      pdf.fontSize(11).fillColor("#203756");
    }
    pageHeader();
    pdf.on("pageAdded", pageHeader);
    const line = (s: string) =>
      pdf
        .fontSize(11)
        .fillColor("#203756")
        .text(s.replaceAll("₹", "INR "))
        .moveDown(0.45);
    pdf
      .fillColor("#007564")
      .fontSize(23)
      .text("TenderIQ  /  Analysis report")
      .moveDown();
    line(t.title + " | " + company.name + " | " + company.industry);
    line("Bid recommendation: " + decision);
    for (const d of t.documents)
      if (Array.isArray(d.sources))
        for (const item of d.sources) {
          if (item && typeof item === "object" && !Array.isArray(item))
            line(
              String(item.name) +
                " | combined pages " +
                item.start +
                "-" +
                item.end,
            );
        }
    if (attachments.length)
      line(
        "Company PDFs (self-declared, authenticity requires review): " +
          attachments
            .map(
              (doc) =>
                doc.name +
                (doc.matchedPage
                  ? " (name on page " + doc.matchedPage + ")"
                  : " (name not found)"),
            )
            .join(", "),
      );
    line(
      "Requirement coverage: " +
        (metrics.percent === null ? "Not scored" : metrics.percent + "%") +
        " | " +
        metrics.passed +
        " passed / " +
        metrics.failed +
        " failed / " +
        metrics.unresolved +
        " unresolved",
    );
    if (metrics.total) {
      let x = 48;
      for (const [n, color] of [
        [metrics.passed, "#007564"],
        [metrics.failed, "#b43838"],
        [metrics.unresolved, "#c08021"],
      ] as const) {
        const width = (490 * n) / metrics.total;
        if (width) pdf.rect(x, pdf.y, width, 9).fill(color);
        x += width;
      }
      pdf.moveDown(1.4);
    }
    line(
      "Match = passed / applicable requirements, including unresolved checks. Informational fields are excluded.",
    );
    for (const [title, status] of [
      ["Failed", "Not Satisfied"],
      ["Missing information", "Missing Company Information"],
      ["Manual review", "Needs Manual Review"],
      ["Unchecked", "Unchecked"],
    ]) {
      const gaps = facts.filter(
        (x, i) => isCriterion(x) && statuses[i] === status,
      );
      if (gaps.length)
        line(
          title +
            ": " +
            gaps
              .map(
                (x) =>
                  x.kind +
                  " (" +
                  (x.value || x.source) +
                  ", p. " +
                  x.page +
                  ")",
              )
              .join(", "),
        );
    }
    line(
      "Missing from profile: " +
        (facts
          .filter(
            (x, i) =>
              x.kind === "document" &&
              statuses[i] === "Missing Company Information",
          )
          .map((x) => x.value || x.source)
          .join(", ") || "None identified"),
    );
    for (const doc of t.documents) {
      if (!Array.isArray(doc.pages)) continue;
      const missing = doc.pages.flatMap((text, i) =>
        typeof text === "string" && text.trim() ? [] : [i + 1],
      );
      if (missing.length)
        line(
          "No readable text on pages " +
            missing.join(", ") +
            ". Check these pages in the original PDF for missing clauses.",
        );
    }
    line("Deadline: " + (t.deadline?.toISOString() || "Verify manually"));
    line(
      "Turnover INR " +
        (company.turnover ?? "unknown") +
        " | FY " +
        (company.financialYear ?? "unknown") +
        " | Experience: " +
        (company.experience ?? "unknown") +
        " | Projects: " +
        (company.completed ?? "unknown"),
    );
    line(
      "Certifications: " + company.certifications.map((c) => c.name).join(", "),
    );
    line(
      "Summary: " +
        facts.length +
        " recorded items. " +
        [
          "Satisfied",
          "Not Satisfied",
          "Missing Company Information",
          "Needs Manual Review",
          "Not Applicable",
          "Unchecked",
        ]
          .map((s) => s + ": " + statuses.filter((x) => x === s).length)
          .join(" / "),
    );
    line(
      "Documents to verify: " +
        (facts
          .filter((x) => x.kind === "document" && x.mandatory)
          .map((x) => x.value || x.source)
          .join(", ") || "None recorded"),
    );
    line(
      "Decision support only. Verify all clauses and deadlines in the original tender. This is not a legal or procurement determination.",
    );
    facts.forEach((x, i) => {
      pdf
        .moveDown()
        .fontSize(13)
        .fillColor("#007564")
        .text(x.kind + " | " + statuses[i]);
      line(
        String(x.value ?? "Unknown") +
          " " +
          (x.unit ?? "") +
          " | " +
          (x.reviewed ? "Reviewed" : "Unverified"),
      );
      line("Page " + x.page + " - " + x.source);
    });
    line(
      "Contract review | Rule-based flags, first match per category per page",
    );
    for (const risk of risks) {
      line(risk.severity + " - " + risk.title + " (p. " + risk.page + ")");
      line(risk.source);
      line(risk.reason + " " + risk.action);
    }
    pdf.end();
  },
);
