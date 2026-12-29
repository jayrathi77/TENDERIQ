import { it, expect } from "vitest";
import request from "supertest";
import { createApp, config } from "./app.js";
const up = async () => true;
const down = async () => {
  throw Error("private failure");
};
it("checks both services", async () => {
  await request(createApp(up, up)).get("/api/health").expect(200);
});
it.each([
  [down, up, false, true],
  [up, down, true, false],
] as const)("reports partial outages", async (db, ai, d, a) => {
  const r = await request(createApp(db, ai)).get("/api/health").expect(503);
  expect(r.body.data).toEqual({ api: true, database: d, ai: a });
  expect(r.text).not.toContain("private");
});
it("rejects invalid settings", () =>
  expect(
    config.safeParse({ DATABASE_URL: "wrong", AI_URL: "bad" }).success,
  ).toBe(false));
it("uses JSON for missing routes", async () => {
  await request(createApp(up, up))
    .get("/unknown")
    .expect(404)
    .expect("Content-Type", /json/);
});
