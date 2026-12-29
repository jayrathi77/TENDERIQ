import { mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
const root = resolve(process.env.STORAGE_DIR || "storage");
const path = (key: string) => {
  if (!/^[a-f0-9-]+\.pdf$/.test(key)) throw Error("Invalid key");
  return resolve(root, key);
};
export const files = {
  async save(bytes: Buffer) {
    await mkdir(root, { recursive: true });
    const key = randomUUID() + ".pdf";
    await writeFile(path(key), bytes, { flag: "wx", mode: 0o600 });
    return key;
  },
  read: (key: string) => readFile(path(key)),
  remove: (key: string) => rm(path(key), { force: true }),
};
