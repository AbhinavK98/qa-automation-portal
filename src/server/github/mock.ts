import type { GhArtifact, GhJob, GhRun } from "./types.js";

const started = Date.now() - 12 * 60_000;

export const mockRuns: GhRun[] = [
  {
    id: 101,
    name: "Playwright",
    display_title: "Create order @ staging",
    status: "completed",
    conclusion: "success",
    html_url: "https://github.com/acme/commerce-e2e/actions/runs/101",
    run_number: 44,
    event: "workflow_dispatch",
    actor: { login: "qa-portal[bot]" },
    created_at: new Date(started).toISOString(),
    updated_at: new Date(started + 8 * 60_000).toISOString(),
    run_started_at: new Date(started).toISOString(),
  },
  {
    id: 102,
    name: "Playwright",
    display_title: "Keyword search @ qa",
    status: "in_progress",
    conclusion: null,
    html_url: "https://github.com/acme/commerce-e2e/actions/runs/102",
    run_number: 45,
    event: "workflow_dispatch",
    actor: { login: "qa-portal[bot]" },
    created_at: new Date(Date.now() - 90_000).toISOString(),
    updated_at: new Date().toISOString(),
    run_started_at: new Date(Date.now() - 90_000).toISOString(),
  },
  {
    id: 103,
    name: "Playwright",
    display_title: "Monthly invoice",
    status: "completed",
    conclusion: "failure",
    html_url: "https://github.com/acme/billing-e2e/actions/runs/103",
    run_number: 12,
    event: "push",
    actor: { login: "alice" },
    created_at: new Date(started - 86400_000).toISOString(),
    updated_at: new Date(started - 86000_000).toISOString(),
  },
];

export const mockJobs: GhJob[] = [
  {
    id: 1,
    name: "e2e",
    status: "in_progress",
    conclusion: null,
    steps: [
      { name: "Set up job", status: "completed", conclusion: "success", number: 1 },
      { name: "Checkout", status: "completed", conclusion: "success", number: 2 },
      { name: "Run Playwright", status: "in_progress", conclusion: null, number: 3 },
    ],
  },
];

export const mockArtifacts: GhArtifact[] = [
  {
    id: 9,
    name: "allure-report",
    size_in_bytes: 2_400_000,
    expired: false,
    expires_at: new Date(Date.now() + 3 * 86400_000).toISOString(),
    archive_download_url: "https://api.github.com/artifacts/9/zip",
  },
];

export function mockLogs(): string {
  return [
    "[00:00:01] Running 3 tests using 2 workers",
    "[00:00:04]   ✓  create-order.spec.ts:12:1 › Create order (3.1s)",
    "[00:00:08]   ✓  edit-order.spec.ts:8:1 › Edit order (2.4s)",
    "[00:00:11]   …  keyword-search.spec.ts:4:1 › Keyword search",
  ].join("\n");
}
