import { z } from "zod";
import { api, fail, ok } from "./api.js";

const refreshMs = 15 * 60 * 1000;
const limit = 2 * 1024 * 1024;
const entries = z.array(z.object({
  reference: z.string().trim().min(1).max(150),
  title: z.string().trim().min(1).max(300),
  issuer: z.string().trim().min(1).max(200),
  deadline: z.iso.datetime({ offset: true }),
  url: z.url({ protocol: /^https$/ }),
})).max(2000);

async function fetchNotices(source: URL) {
  const response = await fetch(source, {
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok || !response.body) throw Error("Feed unavailable");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let json = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) throw Error("Feed too large");
      json += decoder.decode(chunk.value, { stream: true });
    }
    json += decoder.decode();
  } finally {
    await reader.cancel();
  }

  return entries.parse(JSON.parse(json));
}

let cached: Awaited<ReturnType<typeof fetchNotices>> = [];
let lastRefresh = 0;
let refreshing: Promise<void> | undefined;

api.get("/discovery", async (_q, r) => {
  const configured = process.env.TENDER_FEED_URL?.trim();
  if (!configured) return ok(r, { configured: false, notices: [] });

  try {
    const source = new URL(configured);
    if (source.protocol !== "https:" || source.username || source.password)
      throw Error("Invalid feed URL");

    if (Date.now() - lastRefresh >= refreshMs) {
      await (refreshing ??= fetchNotices(source)
        .then((notices) => {
          cached = notices;
          lastRefresh = Date.now();
        })
        .finally(() => { refreshing = undefined; }));
    }

    const now = Date.now();
    const notices = cached.filter((notice) => Date.parse(notice.deadline) > now);
    notices.sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));
    return ok(r, { configured: true, notices });
  } catch {
    return fail(502, "Tender discovery feed is temporarily unavailable.");
  }
});
