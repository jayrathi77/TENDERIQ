import assert from "node:assert/strict";
import request from "../backend/node_modules/supertest/index.js";
import { api, db } from "../backend/dist/api.js";
import { createApp } from "../backend/dist/app.js";
import "../backend/dist/auth.js";
import "../backend/dist/company.js";
import {cleanupFiles} from "../backend/dist/documents.js";
import {files} from "../backend/dist/storage.js";
const app = createApp(
  async () => 1,
  async () => 1,
  api,
);
const a = request.agent(app),
  b = request.agent(app);
const post = (agent, url, body = {}) =>
  agent
    .post("/api/" + url)
    .set("X-TenderIQ", "1")
    .send(body);
try {
  await a.get("/api/companies").expect(401);
  for (const agent of [a, b]) {
    const body = {
      email: crypto.randomUUID() + "@example.org",
      password: crypto.randomUUID(),
    };
    await post(agent, "auth/register", body).expect(200);
    await post(agent, "auth/login", body).expect(200);
    await post(agent, "auth/refresh").expect(200);
  }
  const data = {
    name: "Example",
    industry: "IT",
    location: null,
    financialYear: null,
    turnover: "123",
    experience: 5,
    completed: null,
    established: null,
    gst: true,
    pan: null,
    msme: null,
    certifications: ["ISO 9001"],
    projects: [{ title: "Example", completedAt: "2024-01-01", value: null }],
  };
  const c = (await post(a, "companies", data).expect(200)).body.data;
  assert.equal(c.certifications.length, 1);
  assert.equal((await b.get("/api/companies")).body.data.length, 0);
  await post(b, "companies/" + c.id, data).expect(404);
  await post(a, "companies/" + c.id, data).expect(200);
  const upload=()=>a.post('/api/tenders').set('X-TenderIQ','1').attach('pdf','samples/Orchid.pdf')
  await a.post('/api/tenders').set('X-TenderIQ','1').attach('pdf',Buffer.from('text'),'bad.pdf').expect(400)
  const file=(await upload().expect(202)).body.data
  await upload().expect(409)
  const path='/api/tenders/'+file.id
  await b.get(path+'/pdf').expect(404)
  await b.delete(path).set('X-TenderIQ','1').expect(404)
  const {storageKey}=await db.document.findFirstOrThrow({where:{tenderId:file.id}})
  await a.delete(path).set('X-TenderIQ','1').expect(200)
  await a.get(path).expect(404)
  assert.ok((await files.read(storageKey)).length)
  await cleanupFiles()
  await assert.rejects(files.read(storageKey), {code:"ENOENT"})
  assert.deepEqual(await db.$queryRaw`SELECT * FROM "FileCleanup"`,[])
  await post(a, "auth/logout").expect(200);
  await a.get("/api/companies").expect(401);
  console.log("Auth and profile isolation passed");
} finally {
  await db.$disconnect();
}
