import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseYaml } from "../src/server/util/yaml.ts";

describe("yaml subset parser", () => {
  it("parses catalog.seed.yaml", () => {
    const raw = readFileSync(new URL("../catalog.seed.yaml", import.meta.url), "utf8");
    const data = parseYaml(raw) as {
      projects: Array<{ id: string; workstreams: Array<{ id: string }> }>;
    };
    assert.equal(data.projects.length, 2);
    assert.equal(data.projects[0]?.id, "commerce");
    assert.ok((data.projects[0]?.workstreams.length ?? 0) >= 1);
  });
});
