import { it, expect } from "vitest";
import { check, money, recommend, score } from "./rules.js";
it.each([
  ["INR 2 crore", 20000000],
  ["₹20,00,000", 2000000],
  ["Rupees 2.5 lakh", 250000],
  ["2,34", undefined],
])("normalizes %s", (v, n) => expect(money(String(v))?.toNumber()).toBe(n));
it("flags uncertainty", () => {
  const x = {
    kind: "experience",
    reviewed: true,
    conditional: false,
    mandatory: true,
    unit: "years",
    value: "4",
  };
  const run = (experience: number | null) =>
    check(x, { experience } as Parameters<typeof check>[1], [x]);
  expect(run(null)).toBe("Missing Company Information");
  expect(run(3)).toBe("Not Satisfied");
  expect(run(4)).toBe("Satisfied");
  x.conditional = true;
  expect(run(4)).toBe("Needs Manual Review");
});

it("matches required documents independently and respects expiry", () => {
  const docs = ["PAN card", "Audit", "GST"].map((value) => ({
    kind: "document",
    value,
    unit: null,
    reviewed: true,
    conditional: false,
    mandatory: true,
  }));
  const c = {
    certifications: [
      { name: "pan CARD" },
      { name: "Audit", expiresAt: new Date(0) },
    ],
  } as Parameters<typeof check>[1];
  expect(docs.map((x) => check(x, c, docs))).toEqual([
    "Satisfied",
    "Missing Company Information",
    "Missing Company Information",
  ]);
});
it("withholds positive advice until evidence and deadline are confirmed", () => {
  const rows = (status: string) => [
    { kind: "experience", eligibilityResults: [{ status }] },
  ];
  const future = new Date(Date.now() + 86400000);
  expect(recommend(rows("Satisfied"), future, false)).toMatch(/^Consider/);
  expect(recommend(rows("Satisfied"), future, true)).toMatch(/^Hold/);
  expect(recommend(rows("Satisfied"), null, false)).toMatch(/^Hold/);
  expect(recommend(rows("Not Satisfied"), future, false)).toMatch(/^Do not/);
  expect(recommend(rows("Needs Manual Review"), future, false)).toMatch(
    /^Hold/,
  );
  expect(recommend(rows("Satisfied"), new Date(0), false)).toMatch(/^Do not/);
});

it("scores applicable criteria only, keeping unresolved checks in the denominator", () => {
  const row = (status: string, kind = "experience") => ({
    kind,
    eligibilityResults: [{ status }],
  });
  const checks = [
    row("Satisfied"),
    row("Not Satisfied"),
    row("Missing Company Information"),
    row("Needs Manual Review"),
    row("Not Applicable"),
    row("Needs Manual Review", "issuer"),
  ];
  expect(score(checks)).toEqual({
    passed: 1,
    failed: 1,
    unresolved: 2,
    total: 4,
    percent: 25,
  });
  expect(score([]).percent).toBeNull();
  expect(
    score([...checks, { kind: "projects", eligibilityResults: [] }]).percent,
  ).toBeNull();
});

it("uses distinct completed projects and keeps partial histories unresolved", () => {
  const fact = {
    kind: "projects",
    mandatory: true,
    reviewed: true,
    conditional: false,
    unit: "projects",
    value: "2",
  };
  const project = { title: "Lotus", completedAt: new Date(0) };
  const c = {
    completed: null,
    projectHistories: [project, project],
  } as unknown as Parameters<typeof check>[1];
  expect(check(fact, c, [fact])).toBe("Missing Company Information");
  c.projectHistories?.push({ ...project, title: "Orchid" });
  expect(check(fact, c, [fact])).toBe("Satisfied");
});
it("requires manual review when an uploaded PDF lacks the declared text", () => {
  const fact = {
    kind: "document",
    mandatory: true,
    reviewed: true,
    conditional: false,
    unit: null,
    value: "Audit report",
  };
  const file: { name: string; matchedPage: number | null } = {
    name: "Audit report",
    matchedPage: null,
  };
  const c = { attachments: [file] } as Parameters<typeof check>[1];
  expect(check(fact, c, [fact])).toBe("Needs Manual Review");
  file.matchedPage = 2;
  expect(check(fact, c, [fact])).toBe("Satisfied");
});
