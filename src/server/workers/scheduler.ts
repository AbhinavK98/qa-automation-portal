import { getProjectRecord } from "../db/catalog.js";
import { listScheduleItems, putActivity, putDispatchActor, putScheduleItem } from "../db/users.js";
import { dispatchWorkflow } from "../github/client.js";
import { rememberDispatch } from "../github/pending.js";
import { newId } from "../util/ids.js";
import { cronMatches, nextFire } from "./cron.js";

let lastMinute = "";

export async function schedulerTick(now = new Date()): Promise<number> {
  const stamp = `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}-${now.getUTCHours()}-${now.getUTCMinutes()}`;
  if (stamp === lastMinute) return 0;
  lastMinute = stamp;
  const rows = await listScheduleItems();
  let fired = 0;
  for (const row of rows) {
    if (row.enabled === false) continue;
    const cron = String(row.cron ?? "");
    if (!cronMatches(cron, now)) continue;
    const project = await getProjectRecord(String(row.projectId));
    if (!project) continue;
    const dispatchId = newId("d");
    const createdBy = String(row.createdBy ?? "scheduler");
    rememberDispatch({
      dispatchId,
      userSub: createdBy,
      projectId: project.id,
      testCaseIds: (row.testCaseIds as string[]) ?? [],
      environmentId: String(row.environmentId),
      label: String(row.label),
      createdAt: Date.now(),
    });
    await putDispatchActor(dispatchId, createdBy, row);
    await dispatchWorkflow(project, {
      ref: project.defaultBranch,
      inputs: {
        test_ids: ((row.testCaseIds as string[]) ?? []).join(","),
        environment: String(row.environmentId),
        portal_dispatch_id: dispatchId,
      },
    });
    await putScheduleItem({
      ...row,
      nextFireAt: nextFire(cron, now).toISOString(),
    });
    await putActivity(createdBy, "schedule_fire", String(row.id));
    fired += 1;
  }
  return fired;
}

export function startScheduler(): void {
  setInterval(() => {
    void schedulerTick();
  }, 15_000);
}
