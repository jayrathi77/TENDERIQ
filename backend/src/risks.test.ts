import { expect, it } from "vitest";
import { reviewRisks } from "./risks.js";
it("keeps source pages and separates decimal numbers from sentence breaks", () => {
  const source = "Liquidated damages of 0.5% per week.";
  const rows = reviewRisks(["", "Terms. " + source + " Warranty applies."]);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ source, page: 2, severity: "High" });
  expect(reviewRisks(null)).toEqual([]);
});
