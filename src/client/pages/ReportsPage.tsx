import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { CSSProperties } from "react";
import { reportsListSchema, ticketSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { useNotify } from "../lib/notify";

export function ReportsPage() {
  const { push } = useNotify();
  const [data, setData] = useState<ReturnType<typeof reportsListSchema.parse> | null>(null);

  useEffect(() => {
    void api("/api/reports?page=1&per_page=30", reportsListSchema, { onInvalid: push }).then(setData);
  }, [push]);

  return (
    <div>
      <h1 className="text-xl font-semibold text-slate-900">Reports</h1>
      <ul className="mt-4 space-y-2">
        {!data &&
          [0, 1, 2, 3].map((i) => (
            <li key={i} className="motion-skeleton motion-loop h-16 rounded-[10px] border border-slate-200" />
          ))}
        {data?.reports.map((r, idx) => (
          <li
            key={`${r.projectId}-${r.runId}-${r.artifactId}`}
            style={{ "--row-index": Math.min(idx, 10) } as CSSProperties}
            className="enterprise-card motion-row-enter flex items-center justify-between px-4 py-3 text-sm"
          >
            <div>
              <div className="font-medium text-slate-900">{r.name} · {r.projectId} #{r.runId}</div>
              <div className="tabular-nums text-xs text-slate-500">
                {(r.sizeInBytes / 1_000_000).toFixed(1)} MB · expires {r.expiresAt ?? "unknown"}
              </div>
            </div>
            <Link className="font-medium text-[#2563eb] hover:underline" to={`/reports/${r.projectId}/${r.runId}/${r.artifactId}`}>
              Open →
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReportViewerPage() {
  const { projectId, runId, artifactId } = useParams();
  const { push } = useNotify();
  const [url, setUrl] = useState<string | null>(null);
  const [frameReady, setFrameReady] = useState(false);

  useEffect(() => {
    if (!projectId || !runId || !artifactId) return;
    setFrameReady(false);
    void api(
      `/api/projects/${projectId}/runs/${runId}/artifacts/${artifactId}/view`,
      ticketSchema,
      { method: "POST", onInvalid: push },
    ).then((t) => setUrl(t.url));
  }, [projectId, runId, artifactId, push]);

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] flex-col lg:h-[calc(100vh-3rem)]">
      <h1 className="mb-3 text-xl font-semibold">Allure viewer</h1>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-ink-700 bg-black">
        {(!url || !frameReady) && (
          <div className="absolute inset-0 z-10 flex flex-col gap-4 bg-[#0b1016] p-4 sm:p-6" aria-label="Loading Allure report">
            <div className="motion-skeleton motion-loop h-8 w-56 max-w-full rounded" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="motion-skeleton motion-loop h-24 rounded-lg" />
              <div className="motion-skeleton motion-loop h-24 rounded-lg" />
              <div className="motion-skeleton motion-loop h-24 rounded-lg" />
            </div>
            <div className="motion-skeleton motion-loop min-h-0 flex-1 rounded-lg" />
          </div>
        )}
        {url && (
          <iframe
            title="Allure report"
            className="h-full w-full border-0 transition-opacity duration-200"
            style={{ opacity: frameReady ? 1 : 0 }}
            src={url}
            onLoad={() => setFrameReady(true)}
            sandbox="allow-scripts allow-downloads allow-popups allow-forms"
          />
        )}
      </div>
    </div>
  );
}
