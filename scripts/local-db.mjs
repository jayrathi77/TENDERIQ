import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { openDatabase } from "./open-db.mjs";
import { mkdir } from "node:fs/promises";
const persistent = process.argv.includes("--persist");
if (
  persistent &&
  (process.argv.some((arg) =>
    ["--evaluate", "--live", "--test"].includes(arg),
  ) ||
    process.env.TENDERIQ_API_TEST === "1" ||
    process.env.TENDERIQ_E2E === "1")
)
  throw new Error("--persist only supports the normal local demo");
if (persistent) await mkdir("storage", { recursive: true });
const db = await openDatabase(persistent ? "storage/local-pg" : undefined);
const server = new PGLiteSocketServer({
  db,
  host: "127.0.0.1",
  port: process.argv.includes("--workspace") ? 55444 : process.argv.includes("--evaluate")
    ? 55440
    : process.env.TENDERIQ_API_TEST === "1"
      ? 55441
      : process.env.TENDERIQ_E2E === "1"
        ? 55442
        : process.argv.includes("--live")
          ? 55443
          : 55439,
});
await server.start();
console.log(
  persistent
    ? "Persistent local database ready"
    : "Temporary test database ready",
);
export async function stopDatabase() {
  await server.stop();
  await db.close();
}
process.once("SIGTERM", stopDatabase);
