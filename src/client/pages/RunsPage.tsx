import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Link } from "react-router-dom";
import type { CSSProperties } from "react";
import { z } from "zod";
import { runsListSchema } from "../../shared/schemas";
import { StatusBadge } from "../components/StatusBadge";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { useNotify } from "../lib/notify";

type StatusFilter = "all" | "active" | "passed" | "failed";

export function RunsPage() {
  const { push } = useNotify();
  const [portalOnly, setPortalOnly] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [actorFilter, setActorFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [perPage, setPerPage] = useState(25);
  const [filterEpoch, setFilterEpoch] = useState(0);
  const [data, setData] = useState<ReturnType<typeof runsListSchema.parse> | null>(null);
  const [pulsing, setPulsing] = useState<Set<string>>(() => new Set());
  const prevStatusRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    let stop = false;
    async function load() {
      const next = await api(`/api/runs?portal=${portalOnly}&page=1&per_page=${perPage}`, runsListSchema, { onInvalid: push });
      if (stop) return;
      const changed = new Set<string>();
      const nextMap = new Map<string, string>();
      for (const r of next.runs) {
        const key = `${r.projectId}-${r.id}`;
        const st = r.conclusion ?? r.status;
        nextMap.set(key, st);
        const prev = prevStatusRef.current.get(key);
        if (prev && prev !== st) changed.add(key);
      }
      prevStatusRef.current = nextMap;
      if (changed.size) {
        setPulsing(changed);
        window.setTimeout(() => {
          if (!stop) setPulsing(new Set());
        }, 650);
      }
      setData(next);
    }
    void load();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 10_000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [portalOnly, perPage, push]);

  async function cancel(projectId: string, runId: number) {
    await api(`/api/projects/${projectId}/runs/${runId}/cancel`, z.object({ ok: z.boolean() }), {
      method: "POST",
      onInvalid: push,
    });
  }

  const runs = data?.runs ?? [];
  const projects = useMemo(() => [...new Set(runs.map((r) => r.projectId))], [runs]);
  const actors = useMemo(
    () => [...new Set(runs.map((r) => r.triggeredBy).filter((a): a is string => Boolean(a)))],
    [runs],
  );

  const counts = useMemo(() => {
    let active = 0;
    let passed = 0;
    let failed = 0;
    for (const r of runs) {
      const st = (r.conclusion ?? r.status).toLowerCase();
      if (st === "in_progress" || st === "queued" || st === "pending") active += 1;
      else if (st === "success" || st === "completed") passed += 1;
      else if (st === "failure" || st === "failed") failed += 1;
    }
    return { active, passed, failed };
  }, [runs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runs.filter((r) => {
      if (projectFilter !== "all" && r.projectId !== projectFilter) return false;
      if (actorFilter !== "all" && r.triggeredBy !== actorFilter) return false;
      const st = (r.conclusion ?? r.status).toLowerCase();
      if (statusFilter === "active" && st !== "in_progress" && st !== "queued" && st !== "pending") return false;
      if (statusFilter === "passed" && st !== "success" && st !== "completed") return false;
      if (statusFilter === "failed" && st !== "failure" && st !== "failed") return false;
      if (q && !`${r.displayTitle} ${r.runNumber} ${r.triggeredBy}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [runs, projectFilter, actorFilter, statusFilter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Workflow Runs</h1>
          <p className="text-xs text-slate-500">Across {projects.length || 1} projects</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
          <input
            type="checkbox"
            checked={portalOnly}
            onChange={(e) => {
              setPortalOnly(e.target.checked);
              setFilterEpoch((n) => n + 1);
            }}
          />
          Portal-triggered only
        </label>
      </div>

      {/* Filter Ribbon */}
      <div className="enterprise-card flex flex-wrap items-center gap-2.5 p-3">
        <select
          value={projectFilter}
          onChange={(e) => {
            setProjectFilter(e.target.value);
            setFilterEpoch((n) => n + 1);
          }}
          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
        >
          <option value="all">PROJECT: All projects ({projects.length})</option>
          {projects.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">STATUS:</span>
          {(
            [
              { id: "all", label: "All" },
              { id: "active", label: `Active (${counts.active})` },
              { id: "passed", label: `Passed (${counts.passed})` },
              { id: "failed", label: `Failed (${counts.failed})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                setStatusFilter(pill.id);
                setFilterEpoch((n) => n + 1);
              }}
              className={cn(
                "ui-pill rounded-full border px-2.5 py-1 text-xs font-medium",
                statusFilter === pill.id
                  ? "ui-pill-active border-[#2563eb] bg-[#eff6ff] text-[#2563eb]"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <select
          value={actorFilter}
          onChange={(e) => {
            setActorFilter(e.target.value);
            setFilterEpoch((n) => n + 1);
          }}
          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
        >
          <option value="all">ACTOR: All</option>
          {actors.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>

        <div className="relative w-full min-w-0 sm:min-w-[200px] sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, run #, actor..."
            className="w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
          />
        </div>

        <select
          value={perPage}
          onChange={(e) => setPerPage(Number(e.target.value))}
          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
        >
          <option value={25}>PER PAGE: 25</option>
          <option value={50}>PER PAGE: 50</option>
          <option value={100}>PER PAGE: 100</option>
        </select>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="space-y-2.5 md:hidden">
        {!data &&
          [0, 1, 2].map((i) => (
            <div key={i} className="motion-skeleton motion-loop h-24 rounded-[10px] border border-slate-200" />
          ))}
        {filtered.map((r, idx) => {
          const key = `${r.projectId}-${r.id}`;
          return (
            <div
              key={key}
              style={{ "--row-index": Math.min(idx, 10) } as CSSProperties}
              className={cn(
                "enterprise-card motion-row-enter space-y-2 p-4 text-xs",
                pulsing.has(key) && "motion-row-status-pulse",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="tabular-nums font-mono font-semibold text-slate-700">
                  #{r.runNumber} · {r.projectId}
                </span>
                <StatusBadge status={r.conclusion ?? r.status} />
              </div>
              <div className="text-sm font-medium text-slate-900">{r.displayTitle}</div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                <span>{r.triggeredBy} · {r.durationMs != null ? `${Math.round(r.durationMs / 1000)}s` : "—"}</span>
                <div className="flex items-center gap-3">
                  {r.cancelable && (
                    <button type="button" className="font-medium text-[#dc2626]" onClick={() => void cancel(r.projectId, r.id)}>
                      Cancel
                    </button>
                  )}
                  <Link className="font-medium text-[#2563eb]" to={`/runs/${r.projectId}/${r.id}`}>
                    More details →
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
        {data && filtered.length === 0 && (
          <div className="enterprise-card p-6 text-center text-xs text-slate-400">
            No workflow runs matched your filters.
          </div>
        )}
      </div>

      {/* Desktop Data Table (>= md) */}
      <div className="enterprise-card hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3">RUN ID</th>
              <th className="px-4 py-3">PROJECT</th>
              <th className="px-4 py-3">TITLE</th>
              <th className="px-4 py-3">STATUS</th>
              <th className="px-4 py-3">ACTOR</th>
              <th className="px-4 py-3">STARTED</th>
              <th className="px-4 py-3">DURATION</th>
              <th className="px-4 py-3">DETAILS</th>
              <th className="px-4 py-3">ACTIONS</th>
            </tr>
          </thead>
          <tbody key={filterEpoch} className="divide-y divide-slate-200">
            {!data &&
              [0, 1, 2, 3, 4].map((i) => (
                <tr key={i}>
                  <td colSpan={9} className="px-4 py-3">
                    <div className="motion-skeleton motion-loop h-5 w-full rounded" />
                  </td>
                </tr>
              ))}
            {filtered.map((r, idx) => {
              const key = `${r.projectId}-${r.id}`;
              return (
                <tr
                  key={key}
                  style={{ "--row-index": Math.min(idx, 10) } as CSSProperties}
                  className={cn(
                    "motion-row-enter hover:bg-slate-50/60",
                    pulsing.has(key) && "motion-row-status-pulse",
                  )}
                >
                  <td className="tabular-nums px-4 py-3 font-mono font-medium text-slate-700">{r.runNumber}</td>
                  <td className="px-4 py-3 text-slate-700">{r.projectId}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.displayTitle}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.conclusion ?? r.status} /></td>
                  <td className="px-4 py-3 text-slate-600">{r.triggeredBy}</td>
                  <td className="tabular-nums px-4 py-3 text-slate-500">{new Date(r.createdAt).toLocaleString()}</td>
                  <td className="tabular-nums px-4 py-3 text-slate-500">
                    {r.durationMs != null ? `${Math.round(r.durationMs / 1000)}s` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Link className="font-medium text-[#2563eb] hover:underline" to={`/runs/${r.projectId}/${r.id}`}>
                      More details →
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {r.cancelable ? (
                      <button type="button" className="font-medium text-[#dc2626] hover:underline" onClick={() => void cancel(r.projectId, r.id)}>
                        Cancel
                      </button>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {data && filtered.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  No workflow runs matched your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
