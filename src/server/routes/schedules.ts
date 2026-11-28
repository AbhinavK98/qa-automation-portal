import { createScheduleSchema, patchScheduleSchema } from "../../shared/schemas.js";
import { getProjectById } from "../auth/rbac.js";
import {
  deleteScheduleItem,
  getScheduleItem,
  listScheduleItems,
  putActivity,
  putDispatchActor,
  putScheduleItem,
} from "../db/users.js";
import { dispatchWorkflow } from "../github/client.js";
import { rememberDispatch } from "../github/pending.js";
import { json, type Ctx } from "../http/context.js";
import { HttpError } from "../http/errors.js";
import type { Router } from "../http/router.js";
import { newId } from "../util/ids.js";
import { nextFire } from "../workers/cron.js";

function asSchedule(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    projectId: String(row.projectId),
    cron: String(row.cron),
    timezone: String(row.timezone ?? "UTC"),
    testCaseIds: (row.testCaseIds as string[]) ?? [],
    environmentId: String(row.environmentId),
    label: String(row.label),
    enabled: row.enabled !== false,
    nextFireAt: row.nextFireAt ? String(row.nextFireAt) : nextFire(String(row.cron)).toISOString(),
    createdBy: String(row.createdBy ?? ""),
  };
}

export function registerScheduleRoutes(router: Router): void {
  router.get("/api/schedules", async (ctx) => {
    const rows = await listScheduleItems();
    const user = ctx.user!;
    const schedules = rows
      .map(asSchedule)
      .filter((s) => user.role === "superadmin" || user.projectIds.includes("*") || user.projectIds.includes(s.projectId));
    json(ctx, 200, { schedules });
  });

  router.post("/api/schedules", async (ctx) => {
    const parsed = createScheduleSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    await getProjectById(ctx.user!, parsed.data.projectId);
    const id = newId("sch");
    const row = {
      ...parsed.data,
      id,
      createdBy: ctx.user!.sub,
      nextFireAt: nextFire(parsed.data.cron).toISOString(),
    };
    await putScheduleItem(row);
    await putActivity(ctx.user!.sub, "schedule_create", id);
    json(ctx, 201, asSchedule(row));
  });

  router.patch("/api/schedules", async (ctx) => {
    const parsed = patchScheduleSchema.extend({ id: createScheduleSchema.shape.projectId }).safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const existing = await getScheduleItem(parsed.data.id);
    if (!existing) throw new HttpError(404, "Not found");
    await getProjectById(ctx.user!, String(existing.projectId));
    const next = { ...existing, ...parsed.data };
    await putScheduleItem(next);
    json(ctx, 200, asSchedule(next));
  });

  router.patch("/api/schedules/:id", async (ctx) => {
    const existing = await getScheduleItem(ctx.params.id);
    if (!existing) throw new HttpError(404, "Not found");
    await getProjectById(ctx.user!, String(existing.projectId));
    const parsed = patchScheduleSchema.safeParse(ctx.body);
    if (!parsed.success) throw new HttpError(400, "Invalid payload");
    const next: Record<string, unknown> = { ...existing, ...parsed.data, id: ctx.params.id };
    if (parsed.data.cron) next.nextFireAt = nextFire(String(parsed.data.cron)).toISOString();
    await putScheduleItem(next);
    json(ctx, 200, asSchedule(next));
  });

  router.delete("/api/schedules/:id", async (ctx) => {
    const existing = await getScheduleItem(ctx.params.id);
    if (!existing) throw new HttpError(404, "Not found");
    await getProjectById(ctx.user!, String(existing.projectId));
    await deleteScheduleItem(ctx.params.id);
    json(ctx, 200, { ok: true });
  });

  router.post("/api/schedules/:id/run", async (ctx: Ctx) => {
    const existing = await getScheduleItem(ctx.params.id);
    if (!existing) throw new HttpError(404, "Not found");
    const project = await getProjectById(ctx.user!, String(existing.projectId));
    const dispatchId = newId("d");
    rememberDispatch({
      dispatchId,
      userSub: ctx.user!.sub,
      projectId: project.id,
      testCaseIds: (existing.testCaseIds as string[]) ?? [],
      environmentId: String(existing.environmentId),
      label: String(existing.label),
      createdAt: Date.now(),
    });
    await putDispatchActor(dispatchId, ctx.user!.sub, existing);
    await dispatchWorkflow(project, {
      ref: project.defaultBranch,
      inputs: {
        test_ids: ((existing.testCaseIds as string[]) ?? []).join(","),
        environment: String(existing.environmentId),
        portal_dispatch_id: dispatchId,
      },
    });
    json(ctx, 202, { dispatchId, projectId: project.id, message: "Schedule triggered" });
  });
}
