import {
  createAppReviewSchema,
  createFeedbackSchema,
  triggerPreflightSchema,
  triggerSchema,
} from "../../shared/schemas.js";
import { getProjectById } from "../auth/rbac.js";
import { loadFullCatalog, listProjects, resolveById } from "../db/catalog.js";
import {
  createFeedback,
  getAppReview,
  listAppReviews,
  listFeedback,
  listMyFeedback,
  putAppReview,
} from "../db/feedback.js";
import { getStore, tables } from "../db/index.js";
import { getRunActor, putActivity, putDispatchActor } from "../db/users.js";
import {
  cancelRun,
  getJobs,
  getRunLogs,
  getWorkflowRun,
  isPortalActor,
  listArtifacts,
  listWorkflowRuns,
} from "../github/client.js";
import { rememberDispatch } from "../github/pending.js";
import { json } from "../http/context.js";
import { HttpError } from "../http/errors.js";
import type { Router } from "../http/router.js";
import { caches } from "../util/cache.js";
import { newId } from "../util/ids.js";
import { dispatchWorkflow } from "../github/client.js";
import { issueDownloadTicket, issueViewTicket } from "../reports/tickets.js";
import { artifactKey, presignGet } from "../storage/minio.js";
import { cfg } from "../config.js";

function durationMs(created: string, updated: string): number {
  return Math.max(0, Date.parse(updated) - Date.parse(created));
}

async function toRow(projectId: string, run: Awaited<ReturnType<typeof getWorkflowRun>>) {
  const actor = await getRunActor(String(run.id));
  return {
    id: run.id,
    projectId,
    status: run.status,
    conclusion: run.conclusion,
    displayTitle: run.display_title ?? run.name,
    runNumber: run.run_number,
    htmlUrl: run.html_url,
    actor: run.actor.login,
    portalTriggered: isPortalActor(run.actor.login),
    triggeredBy: actor ?? (isPortalActor(run.actor.login) ? "portal" : run.actor.login),
    createdAt: run.created_at,
    updatedAt: run.updated_at,
    durationMs: durationMs(run.run_started_at ?? run.created_at, run.updated_at),
    cancelable: run.status === "in_progress" || run.status === "queued",
  };
}

export function registerRunRoutes(router: Router): void {
  router.get("/api/summary", async (ctx) => {
    const key = "summary";
    const cached = caches.summary.get(key);
    if (cached) {
      json(ctx, 200, cached);
      return;
    }
    const projects = await listProjects();
    const user = ctx.user!;
    const allowed = projects.filter((p) => user.role === "superadmin" || user.projectIds.includes("*") || user.projectIds.includes(p.id));
    const trendMap = new Map<string, { day: string; runs: number; passed: number; failed: number }>();
    let volume = 0;
    let failures = 0;
    let pass = 0;
    let dur = 0;
    for (const p of allowed) {
      await getProjectById(user, p.id);
      let runs;
      try {
        runs = await listWorkflowRuns(p, 1, 30);
      } catch {
        continue;
      }
      for (const r of runs) {
        volume += 1;
        if (r.conclusion === "failure") failures += 1;
        if (r.conclusion === "success") pass += 1;
        dur += durationMs(r.run_started_at ?? r.created_at, r.updated_at);
        const day = (r.created_at ?? "").slice(0, 10);
        const slot = trendMap.get(day) ?? { day, runs: 0, passed: 0, failed: 0 };
        slot.runs += 1;
        if (r.conclusion === "success") slot.passed += 1;
        if (r.conclusion === "failure") slot.failed += 1;
        trendMap.set(day, slot);
      }
    }
    const payload = {
      passRate: volume ? pass / volume : 0,
      runVolume: volume,
      meanDurationMs: volume ? Math.round(dur / volume) : 0,
      failureCount: failures,
      trend: [...trendMap.values()].sort((a, b) => a.day.localeCompare(b.day)),
    };
    caches.summary.set(key, payload, 20_000);
    json(ctx, 200, payload);
  });

  router.get("/api/runs", async (ctx) => {
    const page = Number(ctx.url.searchParams.get("page") ?? "1");
    const perPage = Number(ctx.url.searchParams.get("per_page") ?? "20");
    const portalOnly = ctx.url.searchParams.get("portal") === "true";
    const projectId = ctx.url.searchParams.get("projectId");
    const projects = await listProjects();
    const user = ctx.user!;
    const selected = projectId ? projects.filter((p) => p.id === projectId) : projects;
    const rows = [];
    for (const p of selected) {
      if (user.role !== "superadmin" && !user.projectIds.includes("*") && !user.projectIds.includes(p.id)) continue;
      await getProjectById(user, p.id);
      let runs;
      try {
        runs = await listWorkflowRuns(p, page, perPage);
      } catch {
        continue;
      }
      for (const r of runs) {
        const row = await toRow(p.id, r);
        if (portalOnly && !row.portalTriggered) continue;
        rows.push(row);
      }
    }
    json(ctx, 200, { runs: rows, page, perPage });
  });

  router.get("/api/active-runs", async (ctx) => {
    const cached = caches.activeRuns.get("active-list");
    if (cached) {
      json(ctx, 200, cached);
      return;
    }
    ctx.url.searchParams.set("status", "in_progress");
    const projects = await listProjects();
    const user = ctx.user!;
    const runs = [];
    for (const p of projects) {
      if (user.role !== "superadmin" && !user.projectIds.includes("*") && !user.projectIds.includes(p.id)) continue;
      await getProjectById(user, p.id);
      let list;
      try {
        list = await listWorkflowRuns(p, 1, 10);
      } catch {
        continue;
      }
      for (const r of list.filter((x) => x.status === "in_progress" || x.status === "queued")) {
        runs.push(await toRow(p.id, r));
      }
    }
    const payload = { runs };
    caches.activeRuns.set("active-list", payload, 4_000);
    json(ctx, 200, payload);
  });

  router.get("/api/runs/:runId/details", async (ctx) => {
    const projects = await listProjects();
    const user = ctx.user!;
    for (const p of projects) {
      if (user.role !== "superadmin" && !user.projectIds.includes("*") && !user.projectIds.includes(p.id)) continue;
      try {
        await getProjectById(user, p.id);
        const run = await getWorkflowRun(p, Number(ctx.params.runId));
        const jobs = await getJobs(p, run.id);
        const logs = await getRunLogs(p, run.id);
        const artifacts = await listArtifacts(p, run.id);
        json(ctx, 200, {
          run: await toRow(p.id, run),
          jobs: jobs.map((j) => ({
            id: j.id,
            name: j.name,
            status: j.status,
            conclusion: j.conclusion,
            steps: j.steps,
          })),
          logs,
          artifacts: artifacts.map((a) => ({
            id: a.id,
            name: a.name,
            sizeInBytes: a.size_in_bytes,
            expired: a.expired,
            expiresAt: a.expires_at,
          })),
        });
        return;
      } catch {
        continue;
      }
    }
    throw new HttpError(404, "Not found");
  });

  router.get("/api/projects/:projectId/runs/:runId/details", async (ctx) => {
    const project = await getProjectById(ctx.user!, ctx.params.projectId);
    const run = await getWorkflowRun(project, Number(ctx.params.runId));
    const jobs = await getJobs(project, run.id);
    const logs = await getRunLogs(project, run.id);
    const artifacts = await listArtifacts(project, run.id);
    json(ctx, 200, {
      run: await toRow(project.id, run),
      jobs: jobs.map((j) => ({
        id: j.id,
        name: j.name,
        status: j.status,
        conclusion: j.conclusion,
        steps: j.steps,
      })),
      logs,
      artifacts: artifacts.map((a) => ({
        id: a.id,
        name: a.name,
        sizeInBytes: a.size_in_bytes,
        expired: a.expired,
        expiresAt: a.expires_at,
      })),
    });
  });

  router.post("/api/projects/:projectId/runs/:runId/cancel", async (ctx) => {
    const project = await getProjectById(ctx.user!, ctx.params.projectId);
    await cancelRun(project, Number(ctx.params.runId));
    await putActivity(ctx.user!.sub, "cancel_run", ctx.params.runId);
    json(ctx, 200, { ok: true });
  });

  router.post("/api/trigger/preflight", async (ctx) => {
    const parsed = triggerPreflightSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const project = await getProjectById(ctx.user!, parsed.data.projectId);
    const catalog = await loadFullCatalog();
    const testCases = [];
    for (const id of parsed.data.testCaseIds) {
      const row = await resolveById(id);
      if (!row || row.entity !== "testcase") throw new HttpError(400, "Invalid payload");
      const tc = catalog.testCases.find((t) => t.id === id);
      if (!tc) throw new HttpError(400, "Invalid payload");
      testCases.push(tc);
    }
    const environment = catalog.environments.find((e) => e.id === parsed.data.environmentId);
    if (!environment) throw new HttpError(400, "Invalid payload");
    json(ctx, 200, {
      ok: true,
      project,
      testCases,
      environment,
      warnings: parsed.data.branch && parsed.data.branch !== project.defaultBranch
        ? [`Non-default branch ${parsed.data.branch}`]
        : [],
    });
  });

  router.post("/api/trigger", async (ctx) => {
    const parsed = triggerSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const project = await getProjectById(ctx.user!, parsed.data.projectId);
    for (const id of parsed.data.testCaseIds) {
      const row = await resolveById(id);
      if (!row || row.entity !== "testcase") throw new HttpError(400, "Invalid payload");
    }
    const dispatchId = newId("d");
    const label = parsed.data.label ?? parsed.data.testCaseIds.join(", ");
    rememberDispatch({
      dispatchId,
      userSub: ctx.user!.sub,
      projectId: project.id,
      testCaseIds: parsed.data.testCaseIds,
      environmentId: parsed.data.environmentId,
      label,
      createdAt: Date.now(),
    });
    await putDispatchActor(dispatchId, ctx.user!.sub, parsed.data);
    await getStore().put(tables().runConfigs, {
      PK: `RUN_CONFIG#${project.id}`,
      SK: dispatchId,
      id: dispatchId,
      projectId: project.id,
      testCaseIds: parsed.data.testCaseIds,
      environmentId: parsed.data.environmentId,
      label,
      createdBy: ctx.user!.sub,
      createdAt: new Date().toISOString(),
      GSI1PK: "RUN_CONFIGS",
      GSI1SK: project.id,
    });
    await dispatchWorkflow(project, {
      ref: parsed.data.branch ?? project.defaultBranch,
      inputs: {
        test_ids: parsed.data.testCaseIds.join(","),
        environment: parsed.data.environmentId,
        portal_dispatch_id: dispatchId,
      },
    });
    await putActivity(ctx.user!.sub, "trigger", `${project.id} ${label}`);
    json(ctx, 202, { dispatchId, projectId: project.id, message: "Workflow dispatched" });
  });

  router.post("/api/projects/:projectId/runs/:runId/artifacts/:artifactId/download", async (ctx) => {
    await getProjectById(ctx.user!, ctx.params.projectId);
    const ticket = issueDownloadTicket({
      projectId: ctx.params.projectId,
      runId: ctx.params.runId,
      artifactId: ctx.params.artifactId,
    });
    json(ctx, 200, {
      ticket,
      url: `/api/downloads/artifacts/${ticket}`,
      expiresInSeconds: 60,
    });
  });

  router.post("/api/projects/:projectId/runs/:runId/artifacts/:artifactId/view", async (ctx) => {
    await getProjectById(ctx.user!, ctx.params.projectId);
    const objectKey = artifactKey(ctx.params.projectId, ctx.params.runId, ctx.params.artifactId);
    const ticket = issueViewTicket({
      projectId: ctx.params.projectId,
      runId: ctx.params.runId,
      artifactId: ctx.params.artifactId,
      objectKey,
    });
    json(ctx, 200, {
      ticket,
      url: `/api/reports/view/${ticket}/index.html`,
      expiresInSeconds: 1800,
    });
  });

  router.get("/api/reports", async (ctx) => {
    const page = Number(ctx.url.searchParams.get("page") ?? "1");
    const perPage = Number(ctx.url.searchParams.get("per_page") ?? "20");
    const projectId = ctx.url.searchParams.get("projectId");
    const projects = await listProjects();
    const user = ctx.user!;
    const reports = [];
    for (const p of projects) {
      if (projectId && p.id !== projectId) continue;
      if (user.role !== "superadmin" && !user.projectIds.includes("*") && !user.projectIds.includes(p.id)) continue;
      await getProjectById(user, p.id);
      const runs = await listWorkflowRuns(p, page, perPage);
      for (const r of runs) {
        const artifacts = await listArtifacts(p, r.id);
        for (const a of artifacts) {
          reports.push({
            projectId: p.id,
            runId: r.id,
            artifactId: a.id,
            name: a.name,
            sizeInBytes: a.size_in_bytes,
            expiresAt: a.expires_at,
            status: r.conclusion ?? r.status,
          });
        }
      }
    }
    json(ctx, 200, { reports, page, perPage });
  });

  router.get("/api/feedback/config", async (ctx) => {
    json(ctx, 200, { enabled: true, maxStars: 5 });
  });

  router.get("/api/feedback/rating", async (ctx) => {
    const [reviews, items, mine] = await Promise.all([
      listAppReviews(),
      listFeedback(),
      getAppReview(ctx.user!.sub),
    ]);
    const source = reviews.length ? reviews : items;
    const count = source.length;
    const average = count ? source.reduce((s, i) => s + i.rating, 0) / count : 0;
    json(ctx, 200, {
      average,
      count,
      myRating: mine?.rating ?? null,
      updatedAt: mine?.updatedAt ?? null,
    });
  });

  router.post("/api/feedback/rating", async (ctx) => {
    const parsed = createAppReviewSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const saved = await putAppReview(ctx.user!.sub, parsed.data.rating);
    const reviews = await listAppReviews();
    const count = reviews.length;
    const average = count ? reviews.reduce((s, i) => s + i.rating, 0) / count : parsed.data.rating;
    json(ctx, 200, {
      average,
      count,
      myRating: saved.rating,
      updatedAt: saved.updatedAt,
    });
  });

  router.get("/api/feedback/mine", async (ctx) => {
    const items = await listMyFeedback(ctx.user!.sub);
    const withUrls = [];
    for (const item of items) {
      withUrls.push({
        ...item,
        screenshotUrl: item.screenshotKey ? await presignGet(item.screenshotKey, 120) : undefined,
      });
    }
    json(ctx, 200, { items: withUrls });
  });

  router.get("/api/feedback", async (ctx) => {
    json(ctx, 200, { items: await listMyFeedback(ctx.user!.sub) });
  });

  router.post("/api/feedback", async (ctx) => {
    const parsed = createFeedbackSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const item = await createFeedback({
      userSub: ctx.user!.sub,
      userName: ctx.user!.name,
      userEmail: ctx.user!.email,
      ...parsed.data,
    });
    json(ctx, 201, item);
  });

  router.post("/api/feedback/attachment-url", async (ctx) => {
    const key = `feedback/${ctx.user!.sub}/${newId("shot")}.png`;
    const url = await presignGet(key, 300);
    json(ctx, 200, { key, url, bucket: cfg.S3_BUCKET });
  });
}
