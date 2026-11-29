import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { ChevronDown, ChevronRight, Flame, Layers, ShieldCheck } from "lucide-react";
import {
  catalogSchema,
  preflightResultSchema,
  triggerResultSchema,
} from "../../shared/schemas";
import { DispatchLoader } from "../components/DispatchLoader";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { useMagnetic } from "../lib/motion3d";
import { useNotify } from "../lib/notify";

type Category = "smoke" | "regression" | "workstream";

const CATEGORIES: { id: Category; name: string; desc: string; icon: typeof Flame }[] = [
  { id: "smoke", name: "Smoke", desc: "Predefined smoke suite", icon: Flame },
  { id: "regression", name: "Regression", desc: "Golden Scenarios / Process Variations", icon: ShieldCheck },
  { id: "workstream", name: "Workstream", desc: "Drill down to team and solution type", icon: Layers },
];

export function RunConfigPage() {
  const { push } = useNotify();
  const [catalog, setCatalog] = useState<ReturnType<typeof catalogSchema.parse> | null>(null);
  const [projectId, setProjectId] = useState("");
  const [category, setCategory] = useState<Category>("smoke");
  const [workstreamId, setWorkstreamId] = useState("");
  const [scenarioId, setScenarioId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [environmentId, setEnvironmentId] = useState("");
  const [showJson, setShowJson] = useState(false);
  const [testDataJson, setTestDataJson] = useState("{}");
  const [dispatching, setDispatching] = useState(false);
  const [message, setMessage] = useState("");
  const startMag = useMagnetic<HTMLButtonElement>(3);

  useEffect(() => {
    void api("/api/catalog", catalogSchema, { onInvalid: push }).then((c) => {
      setCatalog(c);
      const firstProj = c.projects[0]?.id ?? "";
      setProjectId(firstProj);
      const firstEnv = c.environments.find((e) => e.scope === "global" || e.projectId === firstProj)?.id ?? "";
      setEnvironmentId(firstEnv);
    });
  }, [push]);

  const workstreams = useMemo(
    () => catalog?.workstreams.filter((w) => w.projectId === projectId) ?? [],
    [catalog, projectId],
  );
  const scenarios = useMemo(
    () => catalog?.scenarios.filter((s) => (workstreamId ? s.workstreamId === workstreamId : s.projectId === projectId)) ?? [],
    [catalog, projectId, workstreamId],
  );
  const tests = useMemo(() => {
    if (!catalog) return [];
    const byProject = catalog.testCases.filter((t) => t.projectId === projectId);
    if (category === "workstream" && scenarioId) {
      return byProject.filter((t) => t.scenarioId === scenarioId);
    }
    if (category === "workstream" && workstreamId) {
      return byProject.filter((t) => t.workstreamId === workstreamId);
    }
    return byProject;
  }, [catalog, projectId, category, workstreamId, scenarioId]);

  if (!catalog) {
    return (
      <div className="space-y-4">
        <div className="motion-skeleton motion-loop h-10 w-64 rounded-lg" />
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="motion-skeleton motion-loop h-48 rounded-[10px]" />
          ))}
        </div>
      </div>
    );
  }

  const envs = catalog.environments.filter((e) => e.scope === "global" || e.projectId === projectId);
  const activeProject = catalog.projects.find((p) => p.id === projectId);
  const activeEnv = envs.find((e) => e.id === environmentId);
  const allSelected = tests.length > 0 && tests.every((t) => selected.includes(t.id));

  async function trigger() {
    setDispatching(true);
    setMessage("");
    try {
      const body = { projectId, testCaseIds: selected, environmentId };
      await api("/api/trigger/preflight", preflightResultSchema, {
        method: "POST",
        body: JSON.stringify(body),
        onInvalid: push,
      });
      const res = await api("/api/trigger", triggerResultSchema, {
        method: "POST",
        body: JSON.stringify(body),
        onInvalid: push,
      });
      setMessage(`${res.message} (${res.dispatchId})`);
    } catch (err) {
      push(err instanceof Error ? err.message : "Dispatch failed");
    } finally {
      setDispatching(false);
    }
  }

  return (
    <div className="pb-20">
      <DispatchLoader open={dispatching} label="Triggering Playwright Run" />

      {/* Breadcrumb Ribbon */}
      <div>
        <h1 className="font-semibold text-slate-900" style={{ fontSize: "1.4rem" }}>
          Run Configuration
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Pick a test category, then drill down to the test cases you want to dispatch.
        </p>
        <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-600 shadow-sm">
          <span>
            <strong className="text-slate-400">PROJECT:</strong> {activeProject?.name ?? "—"}
          </span>
          <span className="text-slate-300">|</span>
          <span>
            <strong className="text-slate-400">CATEGORY:</strong>{" "}
            {CATEGORIES.find((c) => c.id === category)?.name}
          </span>
          <span className="text-slate-300">|</span>
          <span>
            <strong className="text-slate-400">ENVIRONMENT:</strong> {activeEnv?.name ?? "—"}
          </span>
        </div>
      </div>

      {/* Three-Column Selection Grid */}
      <div className="stage-3d-wrap mt-6 grid gap-5 lg:grid-cols-3">
        {/* Column 1: Project */}
        <div style={{ "--card-index": 0 } as CSSProperties} className="enterprise-card specular-card motion-card-enter p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Project
          </div>
          <div className="mt-3 space-y-2">
            {catalog.projects.map((p) => {
              const active = p.id === projectId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setProjectId(p.id);
                    setWorkstreamId("");
                    setScenarioId("");
                    setSelected([]);
                  }}
                  className={cn(
                    "ui-pill w-full rounded-[10px] border px-3.5 py-2.5 text-left text-sm",
                    active
                      ? "ui-pill-active border-2 border-[#2563eb] bg-[#eff6ff] font-semibold text-[#2563eb]"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <div>{p.name}</div>
                  <div className="font-mono text-[11px] font-normal text-slate-400">
                    {p.repoOwner}/{p.repoName}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Column 2: Test Category */}
        <div style={{ "--card-index": 1 } as CSSProperties} className="enterprise-card motion-card-enter p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Test Category
          </div>
          <div className="mt-3 space-y-2">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={cn(
                    "ui-pill flex w-full items-start gap-3 rounded-[10px] border px-3.5 py-2.5 text-left",
                    active
                      ? "ui-pill-active border-2 border-[#2563eb] bg-[#eff6ff]"
                      : "border-slate-200 bg-white hover:bg-slate-50",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                      active ? "bg-[#2563eb] text-white" : "bg-slate-100 text-slate-500",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <div className={cn("text-sm", active ? "font-semibold text-[#2563eb]" : "font-medium text-slate-800")}>
                      {c.name}
                    </div>
                    <div className="text-xs text-slate-500">{c.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {category === "workstream" && (
            <div className="mt-4 grid gap-2 border-t border-slate-200 pt-3 sm:grid-cols-2">
              <select
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                value={workstreamId}
                onChange={(e) => {
                  setWorkstreamId(e.target.value);
                  setScenarioId("");
                }}
              >
                <option value="">All workstreams</option>
                {workstreams.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
              <select
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                value={scenarioId}
                onChange={(e) => setScenarioId(e.target.value)}
              >
                <option value="">All scenarios</option>
                {scenarios.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Column 3: Environment */}
        <div style={{ "--card-index": 2 } as CSSProperties} className="enterprise-card motion-card-enter p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Environment
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {envs.map((e) => {
              const active = e.id === environmentId;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setEnvironmentId(e.id)}
                  className={cn(
                    "ui-pill rounded-full border px-3.5 py-1.5 text-xs font-medium",
                    active
                      ? "ui-pill-active border-[#2563eb] bg-[#eff6ff] text-[#2563eb]"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {e.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Test Case Selection Pane */}
      <div style={{ "--card-index": 3 } as CSSProperties} className="enterprise-card motion-card-enter mt-5 p-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Select Test Cases</h2>
            <p className="text-xs text-slate-400">Each selection maps to a Playwright test.describe block</p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => setSelected(e.target.checked ? tests.map((t) => t.id) : [])}
            />
            Select all ({tests.length})
          </label>
        </div>

        <div className="mt-3 divide-y divide-slate-100">
          {tests.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-center justify-between py-2.5 text-sm">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selected.includes(t.id)}
                  onChange={(e) =>
                    setSelected((s) => (e.target.checked ? [...s, t.id] : s.filter((x) => x !== t.id)))
                  }
                />
                <span className="font-medium text-slate-800">{t.name}</span>
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-500">
                {t.describe}
              </span>
            </label>
          ))}
          {!tests.length && (
            <p className="py-4 text-center text-xs text-slate-400">No test cases matched the current filter.</p>
          )}
        </div>

        {/* Collapsible Test Data Drawer */}
        <div className="mt-4 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            {showJson ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Test Data (optional JSON)
          </button>
          {showJson && (
            <textarea
              rows={3}
              value={testDataJson}
              onChange={(e) => setTestDataJson(e.target.value)}
              className="ui-expand-enter mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-xs text-slate-800"
            />
          )}
        </div>
      </div>

      {message && (
        <div className="mt-4 rounded-[10px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2.5 text-sm font-medium text-[#16a34a]">
          {message}
        </div>
      )}

      {/* Sticky Bottom Action Bar */}
      <div className="fixed right-0 bottom-0 left-0 z-20 flex items-center justify-between border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-7 lg:left-[240px]">
        <div className="tabular-nums text-xs font-medium text-slate-500">
          {selected.length} / {tests.length} selected
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSelected([])}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            ref={startMag.ref}
            onPointerMove={startMag.onPointerMove}
            onPointerLeave={startMag.onPointerLeave}
            type="button"
            disabled={!selected.length || !environmentId || dispatching}
            onClick={() => void trigger()}
            className="magnetic-btn motion-btn-primary min-h-[40px] rounded-lg bg-[#2563eb] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-40"
          >
            Start Run
          </button>
        </div>
      </div>
    </div>
  );
}
