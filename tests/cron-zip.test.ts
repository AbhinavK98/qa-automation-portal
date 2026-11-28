import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleAllureZip } from "../src/server/reports/zip-build.ts";
import { parseCentralDirectory, readZipFile, reportRoot, safeJoin } from "../src/server/reports/zip.ts";
import { artifactKey, memoryPut } from "../src/server/storage/minio.ts";
import { cronMatches, nextFire } from "../src/server/workers/cron.ts";

describe("cron", () => {
  it("matches a fixed utc minute", () => {
    const d = new Date(Date.UTC(2026, 0, 1, 2, 0, 0));
    assert.equal(cronMatches("0 2 * * *", d), true);
    assert.equal(cronMatches("15 2 * * *", d), false);
  });
  it("computes next fire", () => {
    const from = new Date(Date.UTC(2026, 0, 1, 2, 0, 0));
    const next = nextFire("0 2 * * *", from);
    assert.equal(next.getUTCHours(), 2);
    assert.ok(next.getTime() > from.getTime());
  });
});

describe("zip range reader", () => {
  it("streams index.html from a remote-style zip without extracting the archive", async () => {
    const key = artifactKey("commerce", "101", "9");
    memoryPut(key, sampleAllureZip());
    const entries = await parseCentralDirectory(key);
    const root = reportRoot(entries);
    assert.equal(root, "allure-report/");
    const name = safeJoin(root, "index.html");
    const html = await readZipFile(key, entries.get(name)!);
    assert.match(html.toString("utf8"), /Allure report/);
  });
  it("rejects path traversal", () => {
    assert.throws(() => safeJoin("allure-report/", "../secret"));
  });
});
