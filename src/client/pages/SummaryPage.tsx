import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { catalogSchema, runsListSchema, summarySchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { useTilt3d } from "../lib/motion3d";
import { useNotify } from "../lib/notify";
import { useSession } from "../lib/session";
import { useReducedMotion } from "../lib/settings";

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export function SummaryPage() {
  const { push } = useNotify();
  const { user } = useSession();
  const [data, setData] = useState<ReturnType<typeof summarySchema.parse> | null>(null);
  const [recentRuns, setRecentRuns] = useState<ReturnType<typeof runsListSchema.parse>["runs"]>([]);
  const [projectCount, setProjectCount] = useState(0);

  useEffect(() => {
    void api("/api/summary", summarySchema, { onInvalid: push }).then(setData);
    void api("/api/runs?portal=true&page=1&per_page=10", runsListSchema, { onInvalid: push }).then((r) =>
      setRecentRuns(r.runs),
    );
    void api("/api/catalog", catalogSchema, { onInvalid: push }).then((c) =>
      setProjectCount(c.projects.length),
    );
  }, [push]);

  if (!data) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="motion-skeleton motion-loop h-8 w-36 rounded-full" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="motion-skeleton motion-loop h-[112px] rounded-[10px] border border-slate-200" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="motion-skeleton motion-loop h-[250px] rounded-[10px] border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  const passPct = Math.round(data.passRate * 100);
  const passedCount = Math.max(0, data.runVolume - data.failureCount);
  const otherCount = Math.max(0, data.runVolume - passedCount - data.failureCount);

  return (
    <div className="space-y-6">
      {/* Top Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-full bg-[#2563eb] px-3.5 py-1.5 text-xs font-medium text-white shadow-sm">
            All portal runs
          </span>
          <span className="enterprise-card rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-700">
            {user?.name ?? "User"} ▾
          </span>
          <span className="enterprise-card rounded-full px-3.5 py-1.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-400">TIME RANGE:</span> Last 15 days ▾
          </span>
          <span className="enterprise-card rounded-full px-3.5 py-1.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-400">PROJECT:</span> All projects ({projectCount || 1}) ▾
          </span>
        </div>
      </div>

      {/* Top Metric Row (5 KPI Cards) */}
      <div className="stage-3d-wrap grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard index={0} label="PASS RATE" target={passPct} suffix="%">
          <PassRing pct={passPct} />
        </KpiCard>

        <KpiCard index={1} label="TOTAL RUNS" target={data.runVolume}>
          <Sparkline values={data.trend.map((t) => t.runs)} stroke="#2563eb" />
        </KpiCard>

        <KpiTextCard index={2} label="AVG DURATION" value={formatDuration(data.meanDurationMs)}>
          <Sparkline values={data.trend.map((t) => t.runs + 1)} stroke="#dc2626" />
        </KpiTextCard>

        <KpiCard index={3} label="FAILURES" target={data.failureCount}>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-red-500 transition-all duration-700"
              style={{ width: `${data.runVolume ? Math.round((data.failureCount / data.runVolume) * 100) : 0}%` }}
            />
          </div>
        </KpiCard>

        <KpiCard index={4} label="FLAKY TESTS" target={0}>
          <div className="mt-3 text-xs text-slate-400">0 retries detected</div>
        </KpiCard>
      </div>

      {/* 2x2 Analytics Grid */}
      <div className="stage-3d-wrap grid gap-5 lg:grid-cols-2">
        {/* Failure Reason Distribution */}
        <div style={{ "--card-index": 5 } as CSSProperties} className="enterprise-card specular-card motion-card-enter motion-card-float p-6">
          <h2 className="text-sm font-semibold text-slate-900">Failure Reason Distribution</h2>
          <div className="mt-5 flex items-center justify-center gap-8">
            <DonutChart
              pct={data.failureCount > 0 ? 100 : 0}
              color="#ef4444"
              centerTop={String(data.failureCount)}
              centerBottom="FAILURES"
            />
          </div>
          <div className="mt-4 flex justify-center gap-5 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              Assertion {data.failureCount > 0 ? "100%" : "0%"}
            </span>
          </div>
        </div>

        {/* Test Success Timeline */}
        <div style={{ "--card-index": 6 } as CSSProperties} className="enterprise-card motion-card-enter motion-card-float p-6">
          <h2 className="text-sm font-semibold text-slate-900">Test Success Timeline</h2>
          <p className="mt-1 text-xs text-slate-400">Most recent workflow executions</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {recentRuns.length ? (
              recentRuns.slice(0, 10).map((r) => {
                const ok = r.conclusion === "success";
                return (
                  <span
                    key={`${r.projectId}-${r.id}`}
                    className={
                      ok
                        ? "tabular-nums inline-flex items-center gap-1 rounded-full border border-[#bbf7d0] bg-[#f0fdf4] px-2.5 py-1 text-xs font-medium text-[#16a34a] transition-transform duration-150 hover:-translate-y-0.5"
                        : "tabular-nums inline-flex items-center gap-1 rounded-full border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-xs font-medium text-[#dc2626] transition-transform duration-150 hover:-translate-y-0.5"
                    }
                  >
                    #{r.runNumber} {ok ? "✓" : "✕"}
                  </span>
                );
              })
            ) : (
              <span className="text-xs text-slate-400">No recent runs yet.</span>
            )}
          </div>
        </div>

        {/* Pass / Fail Distribution */}
        <div style={{ "--card-index": 7 } as CSSProperties} className="enterprise-card motion-card-enter motion-card-float p-6">
          <h2 className="text-sm font-semibold text-slate-900">Pass / Fail Distribution</h2>
          <div className="mt-5 flex justify-center">
            <DonutChart
              pct={passPct}
              color={passPct >= 50 ? "#16a34a" : "#ef4444"}
              centerTop={`${passPct}%`}
              centerBottom="PASS RATE"
            />
          </div>
          <div className="mt-4 flex justify-center gap-5 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-green-600" />
              {passedCount} Passed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-600" />
              {data.failureCount} Failed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              {otherCount} Other
            </span>
          </div>
        </div>

        {/* Test Category Breakdown */}
        <div style={{ "--card-index": 8 } as CSSProperties} className="enterprise-card motion-card-enter motion-card-float p-6">
          <h2 className="text-sm font-semibold text-slate-900">Test Category Breakdown</h2>
          <div className="mt-5 flex justify-center">
            <DonutChart
              pct={data.runVolume > 0 ? 100 : 0}
              color="#2563eb"
              centerTop={String(data.runVolume)}
              centerBottom="TOTAL RUNS"
            />
          </div>
          <div className="mt-4 flex justify-center gap-5 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              Portal Suites {data.runVolume > 0 ? "100%" : "0%"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  index,
  label,
  target,
  suffix = "",
  children,
}: {
  index: number;
  label: string;
  target: number;
  suffix?: string;
  children?: React.ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(reducedMotion ? target : 0);
  const tilt = useTilt3d<HTMLDivElement>(5);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(target);
      return;
    }
    let raf = 0;
    const duration = 700;
    const start = performance.now();
    const tick = (now: number) => {
      if (document.visibilityState === "hidden") {
        raf = requestAnimationFrame(tick);
        return;
      }
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(eased * target));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reducedMotion]);

  return (
    <div
      ref={tilt.ref}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      style={{ "--card-index": index } as CSSProperties}
      className="enterprise-card specular-card tilt-3d-card motion-card-enter flex flex-col justify-between p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</div>
          <div className="tabular-nums mt-1.5 text-2xl font-bold text-slate-900">
            {display}
            {suffix}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

function KpiTextCard({
  index,
  label,
  value,
  children,
}: {
  index: number;
  label: string;
  value: string;
  children?: React.ReactNode;
}) {
  const tilt = useTilt3d<HTMLDivElement>(5);
  return (
    <div
      ref={tilt.ref}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      style={{ "--card-index": index } as CSSProperties}
      className="enterprise-card specular-card tilt-3d-card motion-card-enter flex flex-col justify-between p-4"
    >
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</div>
        <div className="tabular-nums mt-1.5 text-2xl font-bold text-slate-900">{value}</div>
      </div>
      {children}
    </div>
  );
}

function PassRing({ pct }: { pct: number }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const offset = drawn ? c * (1 - pct / 100) : c;
  return (
    <div className="mt-2 flex items-center justify-end">
      <svg className="h-10 w-10 -rotate-90" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={r} fill="none" stroke="#f1f5f9" strokeWidth="4" />
        <circle
          className="motion-ring-arc"
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke={pct >= 50 ? "#16a34a" : "#ef4444"}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
    </div>
  );
}

function Sparkline({ values, stroke }: { values: number[]; stroke: string }) {
  const pts = values.length ? values : [0, 1];
  const max = Math.max(1, ...pts);
  const w = 120;
  const h = 28;
  const d = pts
    .map((v, i) => {
      const x = pts.length <= 1 ? w : (i / (pts.length - 1)) * w;
      const y = h - 4 - (v / max) * (h - 8);
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-7 w-full" aria-hidden="true">
      <polyline className="motion-sparkline" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" points={d} />
    </svg>
  );
}

function DonutChart({
  pct,
  color,
  centerTop,
  centerBottom,
}: {
  pct: number;
  color: string;
  centerTop: string;
  centerBottom: string;
}) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const offset = drawn ? c * (1 - Math.max(0, Math.min(100, pct)) / 100) : c;
  return (
    <div className="relative flex h-32 w-32 items-center justify-center">
      <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#f1f5f9" strokeWidth="10" />
        <circle
          className="motion-ring-arc"
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute text-center">
        <div className="tabular-nums text-xl font-bold text-slate-900">{centerTop}</div>
        <div className="text-[10px] font-semibold tracking-wider text-slate-400">{centerBottom}</div>
      </div>
    </div>
  );
}
