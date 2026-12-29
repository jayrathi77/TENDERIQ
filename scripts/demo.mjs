import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
// Direct demo launches need the same project settings as npm run workspace.
const settings = resolve(".env");
if (existsSync(settings)) process.loadEnvFile(settings);
const env = process.env;
env.EMBEDDED_DEMO = "1";
const win = process.platform === "win32";
env.DATABASE_URL =
  "postgresql://postgres@127.0.0.1:55439/postgres?connection_limit=1&sslmode=disable";
env.AI_DATABASE_URL = env.EVAL_DATABASE_URL =
  env.DATABASE_URL.split("?")[0].replace(
    "postgres@",
    "postgres:" + crypto.randomUUID() + "@",
  ) + "?sslmode=disable";
env.AI_URL = "http://127.0.0.1:8000";
env.API_TARGET = "http://127.0.0.1:4000";
env.STORAGE_DIR = resolve(
  process.argv.includes("--persist") ? "storage/local-pdfs" : "storage/demo",
);
if (existsSync(".models/minilm/model.safetensors"))
  env.MINILM_PATH = resolve(".models/minilm");
if (existsSync(".models/tessdata/eng.traineddata")) {
  env.TESSDATA_PREFIX ||= resolve(".models/tessdata");
  env.TENDER_OCR_LANGUAGE ??= "eng";
}
if (existsSync(".models/reranker/model.safetensors") && env.RERANKER_PATH !== "off")
  env.RERANKER_PATH ||= resolve(".models/reranker");
if (env.RERANKER_PATH === "off") delete env.RERANKER_PATH;
const testing = process.argv.includes("--test");
if (testing) {
  env.TENDERIQ_E2E = "1";
  env.DATABASE_URL = env.DATABASE_URL.replace(":55439/", ":55442/");
  env.PORT = "4012";
  env.API_TARGET = "http://127.0.0.1:4012";
  env.AI_URL = "http://127.0.0.1:8012";
  env.STORAGE_DIR = resolve("storage/e2e");
  if (env.TENDERIQ_LIVE_AI !== "1") env.GEMINI_API_KEY = "";
}
const preview = !testing && process.argv.includes("--live");
if (preview) {
  env.DATABASE_URL = env.DATABASE_URL.replace(":55439/", ":55443/");
  env.PORT = "4010";
  env.API_TARGET = "http://127.0.0.1:4010";
  env.AI_URL = "http://127.0.0.1:8010";
  env.STORAGE_DIR = resolve("storage/preview");
}
const workspace = process.argv.includes("--workspace");
if (workspace) {
  if (!process.argv.includes("--persist") || testing || preview || process.argv.includes("--evaluate"))
    throw Error("Use --workspace with --persist only");
  env.DATABASE_URL = env.DATABASE_URL.replace(":55439/", ":55444/");
  env.PORT = "4014";
  env.API_TARGET = "http://127.0.0.1:4014";
  env.AI_URL = "http://127.0.0.1:8014";
  env.AI_DATABASE_URL = env.AI_DATABASE_URL.replace(":55439/", ":55444/");
}
const children = [];
function launch(cwd, bin, args) {
  const child = spawn(bin, args, { cwd, stdio: "inherit", windowsHide: true });
  children.push(child);
  return new Promise((res, rej) => {
    child.on("error", rej);
    child.on("exit", (code) =>
      code ? rej(Error(bin + " exited " + code)) : res(code),
    );
  });
}
function close() {
  for (const c of children) c.kill();
}
process.on("exit", close);

const python = resolve(
  win ? "ai-service/.venv/Scripts/python.exe" : "ai-service/.venv/bin/python",
);
if (process.argv.includes("--evaluate")) {
  await (await import("./benchmark.mjs")).benchmark(python);
  process.exit(0);
}
const { stopDatabase } = await import("./local-db.mjs");
let shutdown;
function stopDemo() {
  return (shutdown ??= (async () => {
    close();
    await stopDatabase();
  })());
}
process.once("SIGINT", () => stopDemo().then(() => process.exit(0)));
const servers = [
  launch("backend", process.execPath, ["dist/server.js"]),
  launch("frontend", process.execPath, [
    "node_modules/vite/bin/vite.js",
    "--host",
    preview ? "127.0.0.2" : "127.0.0.1",
    "--strictPort",
    "--port",
    workspace ? "5184" : testing ? "5185" : preview ? "5180" : "5173",
  ]),
  launch("ai-service", python, [
    "-m",
    "uvicorn",
    "main:app",
    "--host",
    "127.0.0.1",
    "--port",
    new URL(env.AI_URL).port,
  ]),
];
if (process.argv.includes("--test")) {
  await new Promise((r) => setTimeout(r, 5000));
  await launch(".", process.execPath, [
    "node_modules/@playwright/test/cli.js",
    "test",
    "tests/workflow.spec.ts",
    "--reporter=list",
  ]);
  process.exit(0);
}
try {
  await Promise.race(servers);
} finally {
  await stopDemo();
}
process.exit(0);
