import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { catalogOverviewSchema, catalogSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { useNotify } from "../lib/notify";

export function ScenariosPage() {
  const { push } = useNotify();
  const [overview, setOverview] = useState<ReturnType<typeof catalogOverviewSchema.parse> | null>(null);
  const [catalog, setCatalog] = useState<ReturnType<typeof catalogSchema.parse> | null>(null);

  useEffect(() => {
    void Promise.all([
      api("/api/catalog/overview", catalogOverviewSchema, { onInvalid: push }),
      api("/api/catalog", catalogSchema, { onInvalid: push }),
    ]).then(([o, c]) => {
      setOverview(o);
      setCatalog(c);
    });
  }, [push]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Scenarios & Catalog</h1>
        <p className="mt-1 text-xs text-slate-500">Hierarchical test catalog across your assigned projects.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {overview?.projects.map((p, idx) => (
          <div
            key={p.project.id}
            style={{ "--card-index": idx } as CSSProperties}
            className="enterprise-card motion-card-enter motion-card-float p-4 text-sm"
          >
            <div className="font-semibold text-slate-900">{p.project.name}</div>
            <div className="font-mono text-xs text-slate-500">
              {p.project.repoOwner}/{p.project.repoName}
            </div>
            <div className="mt-2.5 text-xs text-slate-500">
              {p.workstreamCount} workstreams · {p.scenarioCount} scenarios · {p.testCaseCount} cases
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        {catalog?.projects.map((p) => (
          <section key={p.id} className="enterprise-card p-5">
            <h2 className="text-base font-semibold text-slate-900">{p.name}</h2>
            {catalog.workstreams.filter((w) => w.projectId === p.id).map((w) => (
              <div key={w.id} className="mt-3 ml-3 border-l-2 border-slate-200 pl-3">
                <div className="text-sm font-medium text-[#2563eb]">{w.name}</div>
                {catalog.scenarios.filter((s) => s.workstreamId === w.id).map((s) => (
                  <div key={s.id} className="mt-2 ml-3">
                    <div className="text-sm font-medium text-slate-800">{s.name}</div>
                    <ul className="mt-1 ml-4 list-disc text-xs text-slate-600">
                      {catalog.testCases.filter((t) => t.scenarioId === s.id).map((t) => (
                        <li key={t.id}>{t.name}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
