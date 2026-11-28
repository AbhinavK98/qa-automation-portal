import { listProjects } from "../db/catalog.js";
import { getRunActor, getUserBySub, putActivity, putRunActor } from "../db/users.js";
import { renderRunEmail, sendMail } from "../email/mailer.js";
import { isPortalActor, listWorkflowRuns } from "../github/client.js";
import { consumeMatchingDispatch } from "../github/pending.js";

const seen = new Map<string, string>();

function durationLabel(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

export async function watcherTick(): Promise<void> {
  const projects = await listProjects();
  for (const project of projects) {
    let runs;
    try {
      runs = await listWorkflowRuns(project, 1, 20);
    } catch {
      continue;
    }
    for (const run of runs) {
      if (run.event === "workflow_dispatch" && isPortalActor(run.actor.login)) {
        const existing = await getRunActor(String(run.id));
        if (!existing) {
          const pending = consumeMatchingDispatch(project.id);
          if (pending) {
            await putRunActor(String(run.id), pending.userSub, project.id);
          }
        }
      }
      const key = `${project.id}:${run.id}`;
      const prev = seen.get(key);
      const status = run.conclusion ?? run.status;
      if (prev && prev !== "completed" && prev !== "failure" && (run.status === "completed" || run.conclusion)) {
        const actor = await getRunActor(String(run.id));
        const user = actor ? await getUserBySub(actor) : undefined;
        if (user) {
          const started = Date.parse(run.run_started_at ?? run.created_at);
          const ended = Date.parse(run.updated_at);
          const mail = renderRunEmail({
            projectName: project.name,
            label: run.display_title ?? run.name,
            status: run.conclusion ?? run.status,
            runUrl: `${process.env.PUBLIC_BASE_URL ?? ""}/runs/${project.id}/${run.id}`,
            duration: durationLabel(Math.max(0, ended - started)),
          });
          await sendMail(user.email, mail.subject, mail.html, mail.text);
          await putActivity(user.sub, "run_completed", `${project.id}#${run.id} ${status}`);
        }
      }
      seen.set(key, status);
    }
  }
}

export function startWatcher(): void {
  void watcherTick();
  setInterval(() => {
    void watcherTick();
  }, 15_000);
}
