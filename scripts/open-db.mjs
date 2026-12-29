import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { readFile, readdir } from "node:fs/promises";

export async function openDatabase(dataDir) {
  const db = new PGlite({ dataDir, extensions: { vector } });
  try {
    const root = new URL("../backend/prisma/migrations/", import.meta.url);
    await db.exec(
      "CREATE TABLE IF NOT EXISTS local_migrations (name text PRIMARY KEY)",
    );
    const applied = new Set(
      (await db.query("SELECT name FROM local_migrations")).rows.map(
        (row) => row.name,
      ),
    );
    for (const name of (await readdir(root)).sort()) {
      if (!/^\d{14}_/.test(name) || applied.has(name)) continue;
      const sql = await readFile(
        new URL(name + "/migration.sql", root),
        "utf8",
      );
      await db.transaction(async (tx) => {
        await tx.exec(sql);
        await tx.query("INSERT INTO local_migrations VALUES ($1)", [name]);
      });
    }
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}
