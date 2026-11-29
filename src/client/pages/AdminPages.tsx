import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { z } from "zod";
import {
  accessRequestsListSchema,
  activityListSchema,
  adminUsersSchema,
  catalogSchema,
  discoverResultSchema,
  feedbackListSchema,
} from "../../shared/schemas";
import { api } from "../lib/api";
import { useNotify } from "../lib/notify";
import { useSession } from "../lib/session";

export function AdminUsersPage() {
  const { push } = useNotify();
  const { user: actor } = useSession();
  const [data, setData] = useState<ReturnType<typeof adminUsersSchema.parse> | null>(null);
  const [requests, setRequests] = useState<ReturnType<typeof accessRequestsListSchema.parse>["requests"]>([]);
  const [catalog, setCatalog] = useState<ReturnType<typeof catalogSchema.parse> | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [inviteRole, setInviteRole] = useState<"user" | "admin" | "superadmin">("user");
  const [inviteProjects, setInviteProjects] = useState<string[]>(["commerce"]);

  async function reload() {
    const [u, r, c] = await Promise.all([
      api("/api/admin/users", adminUsersSchema, { onInvalid: push }),
      api("/api/admin/access-requests", accessRequestsListSchema, { onInvalid: push }),
      api("/api/catalog", catalogSchema, { onInvalid: push }),
    ]);
    setData(u);
    setRequests(r.requests);
    setCatalog(c);
  }

  useEffect(() => {
    void reload();
  }, []);

  async function patchUser(patch: {
    sub: string;
    role?: "user" | "admin" | "superadmin";
    projectIds?: string[];
    active?: boolean;
  }) {
    try {
      await api("/api/admin/users", z.object({ sub: z.string() }).passthrough(), {
        method: "PATCH",
        body: JSON.stringify(patch),
        onInvalid: push,
      });
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to update user");
    }
  }

  const projects = catalog?.projects ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Users & Access Control</h1>
        <p className="mt-1 text-xs text-slate-500">
          Manage roles (`user`, `admin`, `superadmin`), project scopes, and pending access requests in Firestore.
        </p>
      </div>

      {/* Invite Form */}
      <form
        className="enterprise-card space-y-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void api("/api/admin/users", z.object({ sub: z.string() }).passthrough(), {
            method: "POST",
            body: JSON.stringify({
              email,
              name,
              role: inviteRole,
              projectIds: inviteRole === "superadmin" ? ["*"] : inviteProjects,
            }),
            onInvalid: push,
          })
            .then(() => {
              setEmail("");
              setName("");
              return reload();
            })
            .catch((err) => push(err instanceof Error ? err.message : "Invite failed"));
        }}
      >
        <div className="flex flex-wrap gap-2.5">
          <input
            required
            type="email"
            className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 sm:min-w-[180px] sm:flex-1"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            required
            className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 sm:min-w-[150px] sm:flex-1"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as "user" | "admin" | "superadmin")}
          >
            <option value="user">user</option>
            <option value="admin">admin</option>
            {actor?.role === "superadmin" && <option value="superadmin">superadmin</option>}
          </select>
          <button className="motion-btn-primary rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8]">
            Invite user
          </button>
        </div>
        {inviteRole !== "superadmin" && projects.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="font-semibold uppercase tracking-wider text-slate-400">Projects:</span>
            {projects.map((p) => (
              <label key={p.id} className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={inviteProjects.includes(p.id)}
                  onChange={(e) =>
                    setInviteProjects((prev) =>
                      e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id),
                    )
                  }
                />
                {p.name}
              </label>
            ))}
          </div>
        )}
      </form>

      {/* Pending Access Requests */}
      {requests.some((r) => r.status === "PENDING") && (
        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Pending Access Requests
          </h2>
          <ul className="space-y-2">
            {requests
              .filter((r) => r.status === "PENDING")
              .map((req) => (
                <li
                  key={req.requestId}
                  className="enterprise-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div>
                    <div className="font-medium text-slate-900">
                      {req.name} ({req.email}) ·{" "}
                      <span className="rounded-full bg-[#eff6ff] px-2 py-0.5 text-xs font-semibold text-[#2563eb]">
                        {req.requestType}
                      </span>
                      {req.targetProject && (
                        <span className="ml-1.5 font-mono text-xs text-slate-500">
                          {req.targetProject}
                        </span>
                      )}
                    </div>
                    {req.reason && <div className="mt-0.5 text-xs text-slate-500">{req.reason}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void api(`/api/admin/access-requests/${req.requestId}/approve`, z.object({ ok: z.boolean() }).passthrough(), {
                        method: "POST",
                        onInvalid: push,
                      }).then(() => reload())
                    }
                    className="motion-btn-primary rounded-lg bg-[#16a34a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700"
                  >
                    Approve
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}

      {/* Users Directory */}
      <ul className="space-y-2.5 text-sm">
        {data?.users.map((u, idx) => (
          <li
            key={u.sub}
            style={{ "--row-index": Math.min(idx, 10) } as CSSProperties}
            className="enterprise-card motion-row-enter flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div>
              <div className="font-medium text-slate-900">
                {u.name} <span className="text-slate-500">({u.email})</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className={u.active ? "font-medium text-[#16a34a]" : "text-slate-400"}>
                  {u.active ? "● active" : "○ inactive"}
                </span>
                {u.role !== "superadmin" &&
                  projects.map((p) => {
                    const assigned = u.projectIds.includes("*") || u.projectIds.includes(p.id);
                    return (
                      <label key={p.id} className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5">
                        <input
                          type="checkbox"
                          checked={assigned}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...new Set([...u.projectIds.filter((x) => x !== "*"), p.id])]
                              : u.projectIds.filter((x) => x !== p.id && x !== "*");
                            void patchUser({ sub: u.sub, projectIds: next });
                          }}
                        />
                        {p.id}
                      </label>
                    );
                  })}
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <select
                value={u.role}
                disabled={actor?.role !== "superadmin" && u.role === "superadmin"}
                onChange={(e) =>
                  void patchUser({
                    sub: u.sub,
                    role: e.target.value as "user" | "admin" | "superadmin",
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                <option value="user">user</option>
                <option value="admin">admin</option>
                {actor?.role === "superadmin" && <option value="superadmin">superadmin</option>}
              </select>
              <button
                type="button"
                className={u.active ? "text-xs font-medium text-[#dc2626] hover:underline" : "text-xs font-medium text-[#16a34a] hover:underline"}
                onClick={() => void patchUser({ sub: u.sub, active: !u.active })}
              >
                {u.active ? "Deactivate" : "Activate"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminTestMapPage() {
  const { push } = useNotify();
  const [catalog, setCatalog] = useState<ReturnType<typeof catalogSchema.parse> | null>(null);
  const [projectId, setProjectId] = useState("");
  const [workstreamId, setWorkstreamId] = useState("");
  const [scenarioId, setScenarioId] = useState("");
  const [specs, setSpecs] = useState<{ id: string; path: string; describe: string; line: number }[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [linkedMsg, setLinkedMsg] = useState("");

  async function loadCatalog() {
    const c = await api("/api/catalog", catalogSchema, { onInvalid: push });
    setCatalog(c);
    setProjectId((prev) => prev || c.projects[0]?.id || "");
  }

  useEffect(() => {
    void loadCatalog();
  }, []);

  const workstreams = catalog?.workstreams.filter((w) => w.projectId === projectId) ?? [];
  const scenarios = catalog?.scenarios.filter((s) => s.workstreamId === workstreamId) ?? [];

  useEffect(() => {
    if (workstreams.length && !workstreams.some((w) => w.id === workstreamId)) {
      setWorkstreamId(workstreams[0]!.id);
    }
  }, [projectId, workstreams, workstreamId]);

  useEffect(() => {
    if (scenarios.length && !scenarios.some((s) => s.id === scenarioId)) {
      setScenarioId(scenarios[0]!.id);
    }
  }, [workstreamId, scenarios, scenarioId]);

  async function discover() {
    setDiscovering(true);
    setLinkedMsg("");
    try {
      const res = await api("/api/admin/projects", discoverResultSchema, {
        method: "POST",
        body: JSON.stringify({ projectId }),
        onInvalid: push,
      });
      setSpecs(res.specs);
    } catch (err) {
      push(err instanceof Error ? err.message : "Discovery failed");
    } finally {
      setDiscovering(false);
    }
  }

  async function linkSpec(spec: { id: string; describe: string }) {
    if (!workstreamId || !scenarioId) {
      push("Select a workstream and scenario first");
      return;
    }
    const slug = spec.describe
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    await api("/api/admin/test-map", z.object({ ok: z.boolean() }), {
      method: "POST",
      body: JSON.stringify({
        projectId,
        workstreamId,
        scenarioId,
        id: slug || spec.id,
        name: spec.describe,
        describe: spec.describe,
      }),
      onInvalid: push,
    });
    setLinkedMsg(`Added "${spec.describe}" to Firestore catalog.`);
    await loadCatalog();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Test Map</h1>
        <p className="mt-1 text-xs text-slate-500">
          Discover Playwright test.describe blocks from connected GitHub repositories and link them to Firestore.
        </p>
      </div>
      <div className="enterprise-card flex flex-wrap items-center gap-2.5 p-4">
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
          value={workstreamId}
          onChange={(e) => setWorkstreamId(e.target.value)}
        >
          {workstreams.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <select
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          value={scenarioId}
          onChange={(e) => setScenarioId(e.target.value)}
        >
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={discovering || !projectId}
          className="motion-btn-primary rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-50"
          onClick={() => void discover()}
        >
          {discovering ? "Scanning repo…" : "Discover describe blocks"}
        </button>
      </div>
      {linkedMsg && (
        <div className="rounded-lg border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2 text-xs font-medium text-[#16a34a]">
          {linkedMsg}
        </div>
      )}
      <ul className="space-y-2 text-sm">
        {specs.map((s) => (
          <li key={s.id} className="enterprise-card flex items-center justify-between gap-3 px-4 py-2.5 font-mono text-xs text-slate-700">
            <span>
              {s.path}:{s.line} — <strong className="text-slate-900">{s.describe}</strong>
            </span>
            <button
              type="button"
              onClick={() => void linkSpec(s)}
              className="rounded-lg border border-[#2563eb] bg-[#eff6ff] px-3 py-1 font-sans text-xs font-semibold text-[#2563eb] hover:bg-[#2563eb] hover:text-white"
            >
              + Link to Catalog
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminActivityPage() {
  const { push } = useNotify();
  const [data, setData] = useState<ReturnType<typeof activityListSchema.parse> | null>(null);
  useEffect(() => {
    void api("/api/admin/activity", activityListSchema, { onInvalid: push }).then(setData);
  }, [push]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-slate-900">Activity</h1>
      <ul className="space-y-2 text-sm">
        {data?.events.map((e) => (
          <li key={`${e.sub}-${e.timestamp}`} className="enterprise-card px-4 py-2.5 text-slate-700">
            <span className="tabular-nums font-mono text-xs text-slate-400">{e.timestamp}</span> · {e.sub} · <strong>{e.action}</strong> · {e.detail}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminFeedbackPage() {
  const { push } = useNotify();
  const [items, setItems] = useState<ReturnType<typeof feedbackListSchema.parse>["items"]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [selected, setSelected] = useState<ReturnType<typeof feedbackListSchema.parse>["items"][number] | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [nextStatus, setNextStatus] = useState<"NEW" | "REVIEWED" | "RESOLVED">("REVIEWED");
  const [saving, setSaving] = useState(false);

  async function reload() {
    const res = await api("/api/admin/feedback", feedbackListSchema, { onInvalid: push });
    setItems(res.items);
  }

  useEffect(() => {
    void reload();
  }, []);

  const totalCount = items.length;
  const newCount = items.filter((i) => i.status === "NEW").length;
  const reviewedCount = items.filter((i) => i.status === "REVIEWED").length;
  const resolvedCount = items.filter((i) => i.status === "RESOLVED").length;

  const filtered = items.filter((i) => {
    if (categoryFilter !== "All" && i.category !== categoryFilter) return false;
    if (statusFilter !== "All" && i.status !== statusFilter) return false;
    if (priorityFilter !== "All" && i.priority !== priorityFilter) return false;
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${i.userName ?? ""} ${i.userEmail ?? ""} ${i.userSub} ${i.note} ${i.pageRoute ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  function openItem(item: ReturnType<typeof feedbackListSchema.parse>["items"][number]) {
    setSelected(item);
    setNextStatus(item.status);
    setAdminNote(item.adminNote ?? "");
  }

  async function saveTriage() {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await api(
        `/api/admin/feedback/${selected.id}/status`,
        feedbackListSchema.shape.items.element,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus, adminNote }),
          onInvalid: push,
        },
      );
      setSelected(updated);
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setSaving(false);
    }
  }

  function initials(name?: string, sub?: string) {
    const raw = (name || sub || "U").trim();
    const parts = raw.split(/\s+/);
    if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
    return raw.slice(0, 2).toUpperCase();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Feedback</h1>
        <p className="mt-1 text-xs text-slate-500">
          Bug reports, ideas, and general notes submitted through the in-app feedback widget. Superadmin only.
        </p>
      </div>

      {/* 4 KPI Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div style={{ "--card-index": 0 } as CSSProperties} className="enterprise-card motion-card-enter motion-card-float flex items-center gap-3.5 p-4">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#2563eb] text-sm font-bold text-white">
            ▤
          </span>
          <div>
            <div className="tabular-nums text-xl font-bold text-slate-900">{totalCount}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">TOTAL SUBMISSIONS</div>
          </div>
        </div>
        <div style={{ "--card-index": 1 } as CSSProperties} className="enterprise-card motion-card-enter motion-card-float flex items-center gap-3.5 p-4">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            ●
          </span>
          <div>
            <div className="tabular-nums text-xl font-bold text-slate-900">{newCount}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">NEW</div>
          </div>
        </div>
        <div style={{ "--card-index": 2 } as CSSProperties} className="enterprise-card motion-card-enter motion-card-float flex items-center gap-3.5 p-4">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500 text-sm font-bold text-white">
            ◷
          </span>
          <div>
            <div className="tabular-nums text-xl font-bold text-slate-900">{reviewedCount}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">REVIEWED</div>
          </div>
        </div>
        <div style={{ "--card-index": 3 } as CSSProperties} className="enterprise-card motion-card-enter motion-card-float flex items-center gap-3.5 p-4">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#16a34a] text-sm font-bold text-white">
            ✓
          </span>
          <div>
            <div className="tabular-nums text-xl font-bold text-slate-900">{resolvedCount}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">RESOLVED</div>
          </div>
        </div>
      </div>

      {/* Filter & Search Ribbon */}
      <div className="enterprise-card flex flex-wrap items-center gap-2.5 p-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email, or message..."
          className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white sm:min-w-[220px] sm:flex-1"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="All">All categories</option>
          <option value="Bug report">Bug report</option>
          <option value="Feature request">Feature request</option>
          <option value="UI/UX">UI/UX</option>
          <option value="Performance">Performance</option>
          <option value="General">General</option>
          <option value="Question">Question</option>
          <option value="Praise">Praise</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="All">All statuses</option>
          <option value="NEW">New</option>
          <option value="REVIEWED">Reviewed</option>
          <option value="RESOLVED">Resolved</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="All">All priorities</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
          <option value="Critical">Critical</option>
        </select>
        <span className="tabular-nums px-2 text-xs font-medium text-slate-400">
          {filtered.length} of {totalCount}
        </span>
      </div>

      {/* Feedback List */}
      <ul className="space-y-2.5">
        {filtered.map((item, idx) => (
          <li
            key={item.id}
            style={{ "--row-index": Math.min(idx, 10) } as CSSProperties}
            className="motion-row-enter"
          >
            <button
              type="button"
              onClick={() => openItem(item)}
              className="enterprise-card motion-card-float flex w-full items-center justify-between gap-4 p-4 text-left"
            >
              <div className="flex items-start gap-3.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#16a34a] text-xs font-bold text-white">
                  {initials(item.userName, item.userSub)}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                      {item.category}
                    </span>
                    <span
                      className={
                        item.status === "RESOLVED"
                          ? "rounded-full bg-[#f0fdf4] px-2 py-0.5 font-semibold text-[#16a34a]"
                          : item.status === "REVIEWED"
                            ? "rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700"
                            : "rounded-full bg-[#eff6ff] px-2 py-0.5 font-semibold text-[#2563eb]"
                      }
                    >
                      {item.status}
                    </span>
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                      {item.priority}
                    </span>
                    {item.screenshotKey && <span title="Has attachment">📎</span>}
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-900">{item.note}</p>
                  <div className="mt-1 text-xs text-slate-400">
                    {item.userName ?? item.userSub} • {item.pageRoute ?? "Portal"} •{" "}
                    {new Date(item.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <span className="text-slate-400">▾</span>
            </button>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="enterprise-card p-8 text-center text-xs text-slate-400">
            No feedback entries matched your filters.
          </li>
        )}
      </ul>

      {/* Right-Side Triage Drawer */}
      {selected && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-xs"
          onClick={() => setSelected(null)}
        >
          <div
            className="drawer-slide-in flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Feedback Triage
                  </div>
                  <h2 className="mt-1 text-lg font-semibold text-slate-900">
                    {selected.category}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded px-2 py-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  ✕
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800">
                {selected.note}
              </div>

              <dl className="grid grid-cols-2 gap-2 text-xs">
                <dt className="text-slate-400">Author</dt>
                <dd className="text-slate-800">{selected.userName ?? selected.userSub}</dd>
                <dt className="text-slate-400">Email</dt>
                <dd className="text-slate-800">{selected.userEmail ?? "—"}</dd>
                <dt className="text-slate-400">Page</dt>
                <dd className="text-slate-800">{selected.pageRoute ?? "—"}</dd>
                <dt className="text-slate-400">User Agent</dt>
                <dd className="truncate font-mono text-[11px] text-slate-600" title={selected.userAgent}>
                  {selected.userAgent ?? "—"}
                </dd>
              </dl>

              {selected.screenshotUrl && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-slate-500">Screenshot</div>
                  <img
                    alt="feedback attachment"
                    src={selected.screenshotUrl}
                    className="max-h-56 w-full rounded-lg border border-slate-200 object-contain"
                  />
                </div>
              )}

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Status
                </div>
                <div className="mt-2 flex gap-2">
                  {(["NEW", "REVIEWED", "RESOLVED"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setNextStatus(st)}
                      className={
                        nextStatus === st
                          ? "rounded-full border border-[#2563eb] bg-[#eff6ff] px-3 py-1 text-xs font-semibold text-[#2563eb]"
                          : "rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 hover:bg-slate-50"
                      }
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Resolution Note
                </div>
                <textarea
                  rows={3}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Add triage or resolution notes..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600"
              >
                Close
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveTriage()}
                className="motion-btn-primary rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save update"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
