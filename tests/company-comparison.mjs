const entry = `import React from 'react'
import {createRoot} from 'react-dom/client'
import {QueryClientProvider} from '@tanstack/react-query'
import {cache} from '/src/client.ts'
import {Analysis} from '/src/Analysis.tsx'
createRoot(document.querySelector('#root')).render(React.createElement(QueryClientProvider,{client:cache},React.createElement(Analysis,{path:'/tenders/1',open:()=>{}})))
`;
import { chromium } from "@playwright/test";
import { createServer } from "../frontend/node_modules/vite/dist/node/index.js";
import assert from "node:assert/strict";
const server = await createServer({
  root: "frontend",
  configFile: false,
  plugins: [
    {
      name: "comparison",
      resolveId(id) {
        if (id === "/comparison-entry.js")
          return (
            process.cwd().replaceAll("\\", "/") +
            "/frontend/comparison-entry.js"
          );
      },
      load(id) {
        if (id.endsWith("/comparison-entry.js")) return entry;
      },
    },
  ],
  server: { host: "127.0.0.1", port: 5198 },
  esbuild: { jsx: "automatic" },
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => console.log(e.message));
  const calls = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request(),
      url = req.url();
    if (url.endsWith("/evaluate")) calls.push(req.postDataJSON().companyId);
    const data = url.endsWith("/companies")
      ? ["ABC", "Lotus", "Cedar"].map((id) => ({
          id,
          name: id,
          certifications: [],
        }))
      : url.endsWith("/facts")
        ? [
            {
              kind: "experience",
              page: 1,
              value: "2",
              source: "2 years",
              reviewed: true,
              mandatory: true,
            },
          ]
        : url.includes("/assessment/")
          ? {
              decision: "Review",
              passed: 1,
              failed: 0,
              total: 1,
              percent: 100,
              unresolved: 0,
            }
          : [];
    await route.fulfill({ json: { data } });
  });
  await page.route("**/comparison-test", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<div id="root"></div><script type="module" src="/comparison-entry.js">
</script>`,
    }),
  );
  await page.goto(server.resolvedUrls.local[0] + "comparison-test");
  await page.getByText("Compare multiple companies").click();
  for (const name of ["ABC", "Lotus"])
    await page.getByRole("checkbox", { name }).check();
  await page.getByText("Compare selected (2)").click();
  await page.getByRole("button", { name: "Lotus", exact: true }).click();
  assert.deepEqual(calls, ["ABC", "Lotus"]);
  await page.getByText("Compare all (3)").click();
  await page.getByRole("button", { name: "Cedar", exact: true }).waitFor();
  assert.deepEqual(calls, ["ABC", "Lotus", "ABC", "Lotus", "Cedar"]);
  console.log("Comparison passed");
} finally {
  await browser?.close();
  await server.close();
}
