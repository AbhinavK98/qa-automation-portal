import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { z } from "zod";
import { catalogSchema, scheduleSchema, schedulesListSchema, triggerResultSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { useNotify } from "../lib/notify";

export function SchedulesPage() {
  const { push } = useNotify();
  const [list, setList] = useState<ReturnType<typeof schedulesListSchema.parse> | null>(null);
  const [catalog, setCatalog] = useState<ReturnType<typeof catalogSchema.parse> | null>(null);
  const [label, setLabel] = useState("Nightly smoke");
  const [cron, setCron] = useState("0 2 * * *");
  const [projectId, setProjectId] = useState("");
  const [environmentId, setEnvironmentId] = useState("");
  const [testCaseIds, setTestCaseIds] = useState<string[]>([]);

  async function reload() {
    const [s, c] = await Promise.all([
      api("/api/schedules", schedulesListSchema, { onInvalid: push }),
      api("/api/catalog", catalogSchema, { onInvalid: push }),
    ]);
    setList(s);
    setCatalog(c);
    setProjectId((p) => p || c.projects[0]?.id || "");
  }

  useEffect(() => {
    void reload();
  }, []);

  async function create() {
    await api("/api/schedules", scheduleSchema, {
      method: "POST",
      body: JSON.stringify({ projectId, cron, timezone: "UTC", testCaseIds, environmentId, label, enabled: true }),
      onInvalid: push,
    });
    await reload();
  }

  async function runNow(id: string) {
    await api(`/api/schedules/${id}/run`, triggerResultSchema, { method: "POST", onInvalid: push });
  }

  async function remove(id: string) {
    await api(`/api/schedules/${id}`, z.object({ ok: z.boolean() }), { method: "DELETE", onInvalid: push });
    await reload();
  }

  const tests = catalog?.testCases.filter((t) => t.projectId === projectId) ?? [];
  const envs = catalog?.environments.filter((e) => e.scope === "global" || e.projectId === projectId) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Schedules</h1>
        <p className="mt-1 text-xs text-slate-500">Automate recurring Playwright runs on a UTC cron cadence.</p>
      </div>

      <div className="enterprise-card grid gap-3 p-5 md:grid-cols-2">
        <input
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Schedule label"
        />
        <input
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500"
          value={cron}
          onChange={(e) => setCron(e.target.value)}
          placeholder="0 2 * * *"
        />
        <select
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        >
          {catalog?.projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          value={environmentId}
          onChange={(e) => setEnvironmentId(e.target.value)}
        >
          <option value="">Select environment…</option>
          {envs.map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
        <div className="max-h-40 overflow-auto text-sm text-slate-700 md:col-span-2">
          {tests.map((t) => (
            <label key={t.id} className="mr-4 inline-flex items-center gap-1.5 py-1">
              <input
                type="checkbox"
                checked={testCaseIds.includes(t.id)}
                onChange={(e) =>
                  setTestCaseIds((ids) => (e.target.checked ? [...ids, t.id] : ids.filter((x) => x !== t.id)))
                }
              />
              {t.name}
            </label>
          ))}
        </div>
        <div>
          <button
            type="button"
            className="motion-btn-primary rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
            onClick={() => void create()}
          >
            Create schedule
          </button>
        </div>
      </div>

      <ul className="space-y-2.5">
        {list?.schedules.map((s, idx) => (
          <li
            key={s.id}
            style={{ "--row-index": Math.min(idx, 10) } as CSSProperties}
            className="enterprise-card motion-row-enter motion-card-float flex items-center justify-between px-4 py-3 text-sm"
          >
            <div>
              <div className="font-medium text-slate-900">{s.label}</div>
              <div className="tabular-nums font-mono text-xs text-slate-500">
                {s.cron} · next {s.nextFireAt}
              </div>
            </div>
            <div className="flex gap-4 text-xs font-medium">
              <button type="button" className="text-[#2563eb] hover:underline" onClick={() => void runNow(s.id)}>
                Run now
              </button>
              <button type="button" className="text-[#dc2626] hover:underline" onClick={() => void remove(s.id)}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
