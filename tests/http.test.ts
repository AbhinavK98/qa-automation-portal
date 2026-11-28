import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { resolve } from "node:path";
import { getStore } from "../src/server/db/index.ts";
import { bootstrapUsers, seedCatalog } from "../src/server/db/seed.ts";
import { startHttpServer } from "../src/server/http/server.ts";
import { sampleAllureZip } from "../src/server/reports/zip-build.ts";
import { artifactKey, memoryPut } from "../src/server/storage/minio.ts";

process.env.USE_MEMORY_DB = "true";
process.env.MOCK_GITHUB = "true";
process.env.SESSION_SECRET = "test-session-secret-value";

let server: ReturnType<typeof startHttpServer>;
let port = 0;

async function req(path: string, init: RequestInit = {}) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, init);
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers, text };
}

describe("http api", () => {
  before(async () => {
    await getStore().ensureTables();
    await seedCatalog(resolve(process.cwd(), "catalog.seed.yaml"));
    await bootstrapUsers();
    memoryPut(artifactKey("commerce", "101", "9"), sampleAllureZip());
    server = startHttpServer(0);
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("no port");
    port = addr.port;
  });

  after(() => {
    server.close();
  });

  it("health", async () => {
    const res = await req("/api/health");
    assert.equal(res.status, 200);
    assert.equal((res.json as { ok: boolean }).ok, true);
  });

  it("rejects unauthenticated catalog", async () => {
    const res = await req("/api/catalog");
    assert.equal(res.status, 401);
    assert.equal((res.json as { error: string }).error, "Unauthorized");
  });

  it("logs in, lists catalog, preflights and dispatches", async () => {
    const login = await req("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "admin@local.dev", password: "admin" }),
    });
    assert.equal(login.status, 200);
    const token = (login.json as { token: string }).token;
    const auth = { authorization: `Bearer ${token}`, "content-type": "application/json" };
    const catalog = await req("/api/catalog", { headers: auth });
    assert.equal(catalog.status, 200);
    const pre = await req("/api/trigger/preflight", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        projectId: "commerce",
        testCaseIds: ["create-order"],
        environmentId: "staging",
      }),
    });
    assert.equal(pre.status, 200);
    const trig = await req("/api/trigger", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        projectId: "commerce",
        testCaseIds: ["create-order"],
        environmentId: "staging",
      }),
    });
    assert.equal(trig.status, 202);
  });

  it("issues a one-shot download ticket then streams the zip", async () => {
    const login = await req("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "admin@local.dev", password: "admin" }),
    });
    const token = (login.json as { token: string }).token;
    const issued = await req("/api/projects/commerce/runs/101/artifacts/9/download", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(issued.status, 200);
    const ticket = (issued.json as { ticket: string; url: string }).ticket;
    const file = await req(`/api/downloads/artifacts/${ticket}`);
    assert.equal(file.status, 200);
    assert.match(file.headers.get("content-disposition") ?? "", /attachment/);
    const replay = await req(`/api/downloads/artifacts/${ticket}`);
    assert.equal(replay.status, 404);
  });

  it("serves allure assets through a view ticket", async () => {
    const login = await req("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "admin@local.dev", password: "admin" }),
    });
    const token = (login.json as { token: string }).token;
    const issued = await req("/api/projects/commerce/runs/101/artifacts/9/view", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    const ticket = (issued.json as { ticket: string }).ticket;
    const page = await req(`/api/reports/view/${ticket}/index.html`);
    assert.equal(page.status, 200);
    assert.match(page.text, /Allure report/);
    assert.ok(page.headers.get("content-security-policy"));
  });
});
