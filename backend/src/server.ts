import { config, createApp } from "./app.js";
import { db, api } from "./api.js";
import "./auth.js";
import "./company.js";
import { worker } from "./documents.js";
void worker();
import "./analysis.js";
import "./chat.js";
import "./reports.js";
import "./discovery.js";
const env = config.parse(process.env);
createApp(
  () => db.$queryRaw`SELECT '[1,2]'::vector::text AS probe`,
  async () => {
    const response = await fetch(new URL("/health", env.AI_URL), {
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok || (await response.json()).ok !== true)
      throw Error("AI unavailable");
  },
  api,
).listen(env.PORT, process.env.EMBEDDED_DEMO==='1'?'127.0.0.1':'0.0.0.0', () => console.log("TenderIQ API listening on", env.PORT));
