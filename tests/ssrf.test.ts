import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertAllowedUrl, guardedFetch } from "../src/server/github/ssrf.ts";

describe("SSRF allowlist", () => {
  it("allows api.github.com", () => {
    assert.equal(assertAllowedUrl("https://api.github.com/repos/x").hostname, "api.github.com");
  });
  it("allows actions.githubusercontent.com", () => {
    assert.equal(
      assertAllowedUrl("https://pipelines.actions.githubusercontent.com/logs").hostname,
      "pipelines.actions.githubusercontent.com",
    );
  });
  it("rejects arbitrary hosts", () => {
    assert.throws(() => assertAllowedUrl("https://evil.example/steal"));
  });
  it("rejects redirects to disallowed hosts", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/latest/meta-data" },
      });
    try {
      await assert.rejects(() => guardedFetch("https://api.github.com/logs"));
    } finally {
      globalThis.fetch = origFetch;
    }
  });
  it("strips authorization on cross-host allowlisted redirects", async () => {
    const origFetch = globalThis.fetch;
    const seenAuth: Array<string | null> = [];
    let call = 0;
    globalThis.fetch = async (_input, init) => {
      seenAuth.push(new Headers(init?.headers).get("authorization"));
      call += 1;
      if (call === 1) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://pipelines.actions.githubusercontent.com/logs" },
        });
      }
      return new Response("ok", { status: 200 });
    };
    try {
      const res = await guardedFetch("https://api.github.com/logs", {
        headers: { authorization: "Bearer secret" },
      });
      assert.equal(res.status, 200);
      assert.deepEqual(seenAuth, ["Bearer secret", null]);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
