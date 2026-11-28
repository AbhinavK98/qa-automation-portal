import type { Project } from "../../shared/types.js";
import { mockGithub } from "../config.js";
import { caches } from "../util/cache.js";
import { HttpError } from "../http/errors.js";
import { getInstallationToken } from "./app.js";
import { mockArtifacts, mockJobs, mockLogs, mockRuns } from "./mock.js";
import { guardedFetch } from "./ssrf.js";
import type { GhArtifact, GhJob, GhRun } from "./types.js";

async function gh<T>(
  project: Project,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = await getInstallationToken(project.installationId ?? "1");
  const url = `https://api.github.com${path}`;
  const res = await guardedFetch(url, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "user-agent": "qa-automation-portal",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new HttpError(res.status === 404 ? 404 : 502, "Not found");
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function dispatchWorkflow(
  project: Project,
  input: { ref: string; inputs: Record<string, string> },
): Promise<void> {
  if (mockGithub) return;
  const refs = [input.ref, input.ref.startsWith("refs/") ? input.ref : `refs/heads/${input.ref}`];
  let lastErr: unknown;
  for (const ref of refs) {
    try {
      await gh(project, `/repos/${project.repoOwner}/${project.repoName}/actions/workflows/${project.workflowId}/dispatches`, {
        method: "POST",
        body: JSON.stringify({ ref, inputs: input.inputs }),
      });
      return;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new HttpError(502, "Not found");
}

export async function listWorkflowRuns(project: Project, page = 1, perPage = 20): Promise<GhRun[]> {
  const key = `runs:${project.id}:${page}:${perPage}`;
  const cached = caches.runsList.get(key);
  if (cached) return cached as GhRun[];
  if (mockGithub) {
    caches.runsList.set(key, mockRuns, 5_000);
    return mockRuns;
  }
  const data = await gh<{ workflow_runs: GhRun[] }>(
    project,
    `/repos/${project.repoOwner}/${project.repoName}/actions/runs?page=${page}&per_page=${perPage}`,
  );
  caches.runsList.set(key, data.workflow_runs, 5_000);
  return data.workflow_runs;
}

export async function getWorkflowRun(project: Project, runId: number): Promise<GhRun> {
  if (mockGithub) {
    const run = mockRuns.find((r) => r.id === runId);
    if (!run) throw new HttpError(404, "Not found");
    return run;
  }
  return gh<GhRun>(
    project,
    `/repos/${project.repoOwner}/${project.repoName}/actions/runs/${runId}`,
  );
}

export async function getJobs(project: Project, runId: number): Promise<GhJob[]> {
  const key = `jobs:${project.id}:${runId}`;
  const cached = caches.activeRuns.get(key);
  if (cached) return cached as GhJob[];
  if (mockGithub) {
    caches.activeRuns.set(key, mockJobs, 4_000);
    return mockJobs;
  }
  const data = await gh<{ jobs: GhJob[] }>(
    project,
    `/repos/${project.repoOwner}/${project.repoName}/actions/runs/${runId}/jobs`,
  );
  caches.activeRuns.set(key, data.jobs, 4_000);
  return data.jobs;
}

export async function getRunLogs(project: Project, runId: number): Promise<string> {
  if (mockGithub) return mockLogs();
  const token = await getInstallationToken(project.installationId ?? "1");
  const res = await guardedFetch(
    `https://api.github.com/repos/${project.repoOwner}/${project.repoName}/actions/runs/${runId}/logs`,
    {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "user-agent": "qa-automation-portal",
      },
    },
  );
  if (!res.ok) return "";
  return res.text();
}

export async function cancelRun(project: Project, runId: number): Promise<void> {
  if (mockGithub) return;
  await gh(
    project,
    `/repos/${project.repoOwner}/${project.repoName}/actions/runs/${runId}/cancel`,
    { method: "POST" },
  );
}

export async function listArtifacts(project: Project, runId: number): Promise<GhArtifact[]> {
  if (mockGithub) return mockArtifacts;
  const data = await gh<{ artifacts: GhArtifact[] }>(
    project,
    `/repos/${project.repoOwner}/${project.repoName}/actions/runs/${runId}/artifacts`,
  );
  return data.artifacts;
}

export async function listWorkflows(project: Project) {
  const key = `wf:${project.id}`;
  const cached = caches.repoMeta.get(key);
  if (cached) return cached as { id: number; name: string; path: string; state: string }[];
  if (mockGithub) {
    const mock = [
      { id: 1, name: "Playwright", path: ".github/workflows/playwright.yml", state: "active" },
    ];
    caches.repoMeta.set(key, mock, 60_000);
    return mock;
  }
  const data = await gh<{ workflows: { id: number; name: string; path: string; state: string }[] }>(
    project,
    `/repos/${project.repoOwner}/${project.repoName}/actions/workflows`,
  );
  caches.repoMeta.set(key, data.workflows, 60_000);
  return data.workflows;
}

export async function discoverDescribes(project: Project): Promise<
  { id: string; path: string; describe: string; line: number }[]
> {
  if (mockGithub) {
    return [
      { id: "d1", path: "tests/orders/create.spec.ts", describe: "Create order", line: 3 },
      { id: "d2", path: "tests/orders/edit.spec.ts", describe: "Edit order", line: 5 },
      { id: "d3", path: "tests/search/keyword.spec.ts", describe: "Keyword search", line: 2 },
    ];
  }
  const tree = await gh<{ tree: { path: string; type: string }[] }>(
    project,
    `/repos/${project.repoOwner}/${project.repoName}/git/trees/${project.defaultBranch}?recursive=1`,
  );
  const specs = tree.tree.filter((t) => t.type === "blob" && /\.spec\.(ts|js|tsx)$/.test(t.path));
  const out: { id: string; path: string; describe: string; line: number }[] = [];
  for (const spec of specs.slice(0, 40)) {
    const file = await gh<{ content?: string; encoding?: string }>(
      project,
      `/repos/${project.repoOwner}/${project.repoName}/contents/${spec.path}`,
    );
    const text =
      file.encoding === "base64" && file.content
        ? Buffer.from(file.content, "base64").toString("utf8")
        : "";
    const lines = text.split("\n");
    lines.forEach((line, idx) => {
      const m = line.match(/test\.describe(?:\.(?:only|skip|fixme))?\(\s*['"`]([^'"`]+)['"`]/);
      if (m && m[1]) {
        out.push({
          id: `${spec.path}:${idx + 1}`,
          path: spec.path,
          describe: m[1],
          line: idx + 1,
        });
      }
    });
  }
  return out;
}

export function isPortalActor(login: string): boolean {
  return login.endsWith("[bot]");
}
