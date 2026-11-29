import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { runDetailsSchema, ticketSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { useNotify } from "../lib/notify";
import { QaLoader3d } from "../components/QaLoader3d";
import { StatusBadge } from "../components/StatusBadge";

export function RunDetailPage() {
  const { projectId, runId } = useParams();
  const { push } = useNotify();
  const [data, setData] = useState<ReturnType<typeof runDetailsSchema.parse> | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    let stop = false;
    async function poll() {
      if (!projectId || !runId) return;
      const next = await api(`/api/projects/${projectId}/runs/${runId}/details`, runDetailsSchema, { onInvalid: push });
      if (!stop) setData(next);
    }
    void poll();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [projectId, runId, push]);

  useEffect(() => {
    const t = setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  if (!data) {
    return (
      <div className="space-y-4">
        <div className="enterprise-card flex justify-center py-8">
          <QaLoader3d label="Fetching Run Telemetry…" sublabel="Streaming GitHub Actions jobs & logs" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="motion-skeleton motion-loop h-64 rounded-xl border border-slate-200" />
          <div className="motion-skeleton motion-loop h-64 rounded-xl border border-slate-200" />
        </div>
      </div>
    );
  }

  async function download(artifactId: number) {
    const t = await api(
      `/api/projects/${projectId}/runs/${runId}/artifacts/${artifactId}/download`,
      ticketSchema,
      { method: "POST", onInvalid: push },
    );
    window.location.href = t.url;
  }

  const totalSteps = data.jobs.reduce((acc, j) => acc + j.steps.length, 0);
  const doneSteps = data.jobs.reduce(
    (acc, j) => acc + j.steps.filter((s) => s.status === "completed").length,
    0,
  );
  const isQueued = data.run.status === "queued";
  const pct = totalSteps > 0 ? doneSteps / totalSteps : 0;
  const terminalState = data.run.conclusion ?? data.run.status;
  const isSuccess = terminalState === "success" || terminalState === "completed";
  const isFailure = terminalState === "failure";

  return (
    <div className={cn(isFailure && "motion-fail-shake")}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{data.run.displayTitle}</h1>
          <p className="tabular-nums mt-1 text-sm text-slate-400">
            #{data.run.runNumber} · live for {elapsed}s this session
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isSuccess && (
            <svg className="h-5 w-5 text-teal-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <path className="motion-check-path" strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          )}
          <StatusBadge status={terminalState} />
        </div>
      </div>

      {/* Indeterminate shimmer while queued; determinate GPU scaleX fill once steps arrive */}
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        {isQueued || totalSteps === 0 ? (
          <div className="motion-skeleton motion-loop h-full w-full" />
        ) : (
          <div
            className={cn(
              "h-full origin-left transition-transform duration-300",
              isFailure ? "bg-red-500" : "bg-[#2563eb]",
            )}
            style={{ transform: `scaleX(${Math.max(0.04, pct)})` }}
          />
        )}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div style={{ "--card-index": 0 } as CSSProperties} className="enterprise-card motion-card-enter p-4">
          <h2 className="text-sm font-semibold text-slate-900">Jobs</h2>
          {data.jobs.map((job) => (
            <div key={job.id} className="mt-3">
              <div className="flex items-center justify-between text-sm text-slate-800">
                <span>{job.name}</span>
                <StatusBadge status={job.conclusion ?? job.status} />
              </div>
              <ol className="mt-2 space-y-1 text-sm text-slate-600">
                {job.steps.map((s) => (
                  <li key={s.number} className="flex items-center justify-between font-mono text-xs">
                    <span className="flex items-center gap-1.5">
                      {s.status === "completed" && (
                        <svg className="h-3.5 w-3.5 text-[#16a34a]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                          <path className="motion-check-path" strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                      {s.number}. {s.name}
                    </span>
                    <span>{s.conclusion ?? s.status}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <div style={{ "--card-index": 1 } as CSSProperties} className="motion-card-enter rounded-[10px] border border-slate-200 bg-slate-900 p-4 text-slate-100">
          <h2 className="text-sm font-semibold text-slate-100">Console</h2>
          <pre className="mt-2 max-h-80 overflow-auto font-mono text-xs text-emerald-300">{data.logs}</pre>
        </div>
      </div>
      <div style={{ "--card-index": 2 } as CSSProperties} className="enterprise-card motion-card-enter mt-4 p-4">
        <h2 className="text-sm font-semibold text-slate-900">Artifacts</h2>
        <ul className="mt-2 space-y-2 text-sm text-slate-700">
          {data.artifacts.map((a) => (
            <li key={a.id} className="flex items-center justify-between">
              <span>{a.name} · {(a.sizeInBytes / 1_000_000).toFixed(1)} MB</span>
              <span className="flex gap-3">
                <button type="button" className="font-medium text-[#2563eb] hover:underline" onClick={() => void download(a.id)}>
                  Download
                </button>
                <Link className="font-medium text-[#2563eb] hover:underline" to={`/reports/${projectId}/${runId}/${a.id}`}>
                  View report
                </Link>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
