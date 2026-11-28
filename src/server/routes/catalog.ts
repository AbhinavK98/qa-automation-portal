import { getProjectById, requireRole } from "../auth/rbac.js";
import {
  loadFullCatalog,
  listDiscovered,
  listEnvironments,
  listProjects,
  listScenarios,
  listWorkstreams,
  putDiscoveredSpec,
  putTestCase,
} from "../db/catalog.js";
import { json, type Ctx } from "../http/context.js";
import { HttpError } from "../http/errors.js";
import { discoverDescribes, listWorkflows } from "../github/client.js";
import type { Router } from "../http/router.js";
import { z } from "zod";

function scopedProjects(ctx: Ctx) {
  if (!ctx.user) throw new HttpError(401, "Unauthorized");
  return ctx.user;
}

function filterCatalogForUser(
  full: Awaited<ReturnType<typeof loadFullCatalog>>,
  user: NonNullable<Ctx["user"]>,
) {
  if (user.role === "superadmin" || user.projectIds.includes("*")) return full;
  const allowed = new Set(user.projectIds);
  return {
    projects: full.projects.filter((p) => allowed.has(p.id)),
    workstreams: full.workstreams.filter((w) => allowed.has(w.projectId)),
    scenarios: full.scenarios.filter((s) => allowed.has(s.projectId)),
    testCases: full.testCases.filter((t) => allowed.has(t.projectId)),
    environments: full.environments.filter(
      (e) => e.scope === "global" || (e.projectId ? allowed.has(e.projectId) : false),
    ),
  };
}

export function registerCatalogRoutes(router: Router): void {
  router.get("/api/projects", async (ctx) => {
    const user = scopedProjects(ctx);
    const all = await listProjects();
    const projects =
      user.role === "superadmin" || user.projectIds.includes("*")
        ? all
        : all.filter((p) => user.projectIds.includes(p.id));
    json(ctx, 200, { projects });
  });

  router.get("/api/workstreams", async (ctx) => {
    const user = scopedProjects(ctx);
    const projectId = ctx.url.searchParams.get("projectId");
    if (!projectId) throw new HttpError(400, "Invalid payload");
    await getProjectById(user, projectId);
    json(ctx, 200, { workstreams: await listWorkstreams(projectId) });
  });

  router.get("/api/scenarios", async (ctx) => {
    const user = scopedProjects(ctx);
    const workstreamId = ctx.url.searchParams.get("workstreamId");
    const projectId = ctx.url.searchParams.get("projectId");
    if (!workstreamId || !projectId) throw new HttpError(400, "Invalid payload");
    await getProjectById(user, projectId);
    json(ctx, 200, { scenarios: await listScenarios(workstreamId) });
  });

  router.get("/api/catalog", async (ctx) => {
    const user = scopedProjects(ctx);
    const full = await loadFullCatalog();
    json(ctx, 200, filterCatalogForUser(full, user));
  });

  router.get("/api/catalog/overview", async (ctx) => {
    const user = scopedProjects(ctx);
    const full = filterCatalogForUser(await loadFullCatalog(), user);
    json(ctx, 200, {
      projects: full.projects.map((project) => ({
        project,
        workstreamCount: full.workstreams.filter((w) => w.projectId === project.id).length,
        scenarioCount: full.scenarios.filter((s) => s.projectId === project.id).length,
        testCaseCount: full.testCases.filter((t) => t.projectId === project.id).length,
      })),
    });
  });

  router.get("/api/workflows", async (ctx) => {
    const user = scopedProjects(ctx);
    const projects = await listProjects();
    const allowed =
      user.role === "superadmin"
        ? projects
        : projects.filter((p) => user.projectIds.includes(p.id) || user.projectIds.includes("*"));
    const workflows = [];
    for (const p of allowed) {
      await getProjectById(user, p.id);
      let list;
      try {
        list = await listWorkflows(p);
      } catch {
        continue;
      }
      for (const w of list) {
        workflows.push({
          projectId: p.id,
          id: String(w.id),
          name: w.name,
          path: w.path,
          state: w.state,
        });
      }
    }
    json(ctx, 200, { workflows });
  });

  router.get("/api/admin/projects", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    json(ctx, 200, { projects: await listProjects() });
  });

  router.post("/api/admin/projects", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    const schema = z.object({
      projectId: z.string(),
      describe: z.string().optional(),
    });
    const parsed = schema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const project = await getProjectById(ctx.user!, parsed.data.projectId);
    const specs = await discoverDescribes(project);
    for (const spec of specs) await putDiscoveredSpec(project.id, spec);
    json(ctx, 200, { specs });
  });

  router.get("/api/admin/test-map", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    const projectId = ctx.url.searchParams.get("projectId");
    if (!projectId) throw new HttpError(400, "Invalid payload");
    await getProjectById(ctx.user!, projectId);
    json(ctx, 200, { specs: await listDiscovered(projectId) });
  });

  router.post("/api/admin/test-map", async (ctx) => {
    requireRole(ctx.user!, ["admin", "superadmin"]);
    const schema = z.object({
      projectId: z.string(),
      scenarioId: z.string(),
      workstreamId: z.string(),
      id: z.string(),
      name: z.string(),
      describe: z.string(),
    });
    const parsed = schema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    await getProjectById(ctx.user!, parsed.data.projectId);
    await putTestCase({
      id: parsed.data.id,
      scenarioId: parsed.data.scenarioId,
      workstreamId: parsed.data.workstreamId,
      projectId: parsed.data.projectId,
      name: parsed.data.name,
      describe: parsed.data.describe,
    });
    json(ctx, 201, { ok: true });
  });

  router.get("/api/environments", async (ctx) => {
    const projectId = ctx.url.searchParams.get("projectId") ?? undefined;
    if (projectId) await getProjectById(ctx.user!, projectId);
    json(ctx, 200, { environments: await listEnvironments(projectId) });
  });
}
