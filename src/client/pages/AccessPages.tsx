import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { accessRequestSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { useMagnetic } from "../lib/motion3d";
import { ErrorBar, useNotify } from "../lib/notify";

const publicProjectsSchema = z.object({
  projects: z.array(z.object({ id: z.string(), name: z.string() })),
});

export function NoAccessPage() {
  return (
    <div className="grid min-h-screen place-items-center p-6" style={{ backgroundColor: "var(--bg-canvas)" }}>
      <div className="enterprise-card-elevated max-w-md p-8 text-center">
        <h1 className="text-xl font-semibold text-slate-900">No portal access</h1>
        <p className="mt-2 text-sm text-slate-500">
          Your identity is valid, but it is not on the allowlist. Request access from an administrator.
        </p>
        <Link className="mt-5 inline-block text-sm font-medium text-[#2563eb] hover:underline" to="/request-access">
          Request access →
        </Link>
      </div>
    </div>
  );
}

export function AccessRequestPage() {
  const { push } = useNotify();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [requestType, setRequestType] = useState<"PROJECT" | "ADMIN">("PROJECT");
  const [forSelf, setForSelf] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [beneficiaryEmail, setBeneficiaryEmail] = useState("");
  const [targetProject, setTargetProject] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const sendMag = useMagnetic<HTMLButtonElement>(4);

  useEffect(() => {
    void api("/api/public/projects", publicProjectsSchema, { onInvalid: push }).then((res) => {
      setProjects(res.projects);
      setTargetProject(res.projects[0]?.id ?? "");
    });
  }, [push]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      requestType,
      targetProject: requestType === "PROJECT" ? targetProject : undefined,
      forSelf,
      name,
      email,
      beneficiaryName: forSelf ? undefined : beneficiaryName,
      beneficiaryEmail: forSelf ? undefined : beneficiaryEmail,
      reason,
    };
    const valid = accessRequestSchema.safeParse(payload);
    if (!valid.success) {
      push("Please enter a valid name and work email.");
      return;
    }
    setSubmitting(true);
    try {
      await api("/api/public/access-requests", z.object({ ok: z.boolean() }).passthrough(), {
        method: "POST",
        body: JSON.stringify(payload),
        onInvalid: push,
      });
      setDone(true);
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to submit request");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="hero-ambient-stage stage-3d-wrap flex min-h-screen flex-col items-center justify-center p-6" style={{ backgroundColor: "var(--bg-canvas)" }}>
      <ErrorBar />

      <div
        style={{ "--card-index": 0 } as CSSProperties}
        className="enterprise-card specular-card motion-card-enter relative z-10 mb-6 flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-600"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#2563eb] text-[10px] font-bold text-white">
          QA
        </span>
        <span>Self-Hosted Enterprise</span>
      </div>

      {done ? (
        <div className="enterprise-card-elevated w-full max-w-[540px] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f0fdf4] text-lg font-bold text-[#16a34a]">
            ✓
          </div>
          <h1 className="mt-4 text-xl font-semibold text-slate-900">Request sent</h1>
          <p className="mt-2 text-sm text-slate-500">
            We&apos;ve notified the administrator with your details. You should receive a follow-up at{" "}
            <strong className="text-slate-700">{email}</strong>.
          </p>
          <Link
            to="/login"
            className="motion-btn-primary mt-6 inline-block rounded-lg bg-[#2563eb] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1d4ed8]"
          >
            ← Back to sign in
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => void submit(e)}
          style={{ "--card-index": 1 } as CSSProperties}
          className="enterprise-card-elevated motion-card-enter w-full max-w-[560px] p-5 sm:p-9"
        >
          <Link to="/login" className="text-xs font-medium text-slate-500 hover:text-slate-800">
            ← Back to sign in
          </Link>

          <h1 className="mt-3 text-2xl font-bold text-slate-900">Request access</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Not sure if you have access, or need it for a colleague? Submit this short form and the right administrator will be notified by email.
          </p>

          {/* WHAT ARE YOU REQUESTING? */}
          <div className="mt-6">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              WHAT ARE YOU REQUESTING?
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setRequestType("PROJECT")}
                className={cn(
                  "category-tile rounded-[10px] border p-3.5 text-left",
                  requestType === "PROJECT"
                    ? "border-[#2563eb] bg-[#eff6ff]"
                    : "border-slate-200 bg-white",
                )}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span className={cn("h-3.5 w-3.5 rounded-full border-4", requestType === "PROJECT" ? "border-[#2563eb] bg-white" : "border-slate-300")} />
                  Project access
                </div>
                <div className="mt-1 pl-5 text-xs text-slate-500">Sent to the project&apos;s administrator</div>
              </button>

              <button
                type="button"
                onClick={() => setRequestType("ADMIN")}
                className={cn(
                  "category-tile rounded-[10px] border p-3.5 text-left",
                  requestType === "ADMIN"
                    ? "border-[#2563eb] bg-[#eff6ff]"
                    : "border-slate-200 bg-white",
                )}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span className={cn("h-3.5 w-3.5 rounded-full border-4", requestType === "ADMIN" ? "border-[#2563eb] bg-white" : "border-slate-300")} />
                  Become an administrator
                </div>
                <div className="mt-1 pl-5 text-xs text-slate-500">Sent to the super-administrator</div>
              </button>
            </div>
          </div>

          {/* WHO NEEDS ACCESS? */}
          <div className="mt-5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              WHO NEEDS ACCESS?
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setForSelf(true)}
                className={cn(
                  "category-tile rounded-[10px] border p-3.5 text-left",
                  forSelf ? "border-[#2563eb] bg-[#eff6ff]" : "border-slate-200 bg-white",
                )}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span className={cn("h-3.5 w-3.5 rounded-full border-4", forSelf ? "border-[#2563eb] bg-white" : "border-slate-300")} />
                  Me
                </div>
                <div className="mt-1 pl-5 text-xs text-slate-500">Requesting for myself</div>
              </button>

              <button
                type="button"
                onClick={() => setForSelf(false)}
                className={cn(
                  "category-tile rounded-[10px] border p-3.5 text-left",
                  !forSelf ? "border-[#2563eb] bg-[#eff6ff]" : "border-slate-200 bg-white",
                )}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span className={cn("h-3.5 w-3.5 rounded-full border-4", !forSelf ? "border-[#2563eb] bg-white" : "border-slate-300")} />
                  Someone else
                </div>
                <div className="mt-1 pl-5 text-xs text-slate-500">Requesting on behalf of a colleague</div>
              </button>
            </div>
          </div>

          {/* YOUR DETAILS */}
          <div className="mt-5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              YOUR DETAILS
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-700">
                Full name
                <input
                  required
                  placeholder="Jane Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Work email
                <input
                  required
                  type="email"
                  placeholder="jane.doe@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </label>
            </div>
          </div>

          {!forSelf && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-700">
                Colleague&apos;s name
                <input
                  placeholder="Alex Smith"
                  value={beneficiaryName}
                  onChange={(e) => setBeneficiaryName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Colleague&apos;s work email
                <input
                  type="email"
                  placeholder="alex.smith@company.com"
                  value={beneficiaryEmail}
                  onChange={(e) => setBeneficiaryEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </label>
            </div>
          )}

          {/* WHICH PROJECT? */}
          {requestType === "PROJECT" && (
            <div className="mt-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                WHICH PROJECT?
              </div>
              <label className="mt-2 block text-xs font-medium text-slate-700">
                Project
                <select
                  value={targetProject}
                  onChange={(e) => setTargetProject(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.id})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {/* WHY DO YOU NEED ACCESS? */}
          <div className="mt-5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              WHY DO YOU NEED ACCESS? <span className="font-normal normal-case">(optional)</span>
            </div>
            <div className="relative mt-2">
              <textarea
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="A short note for the administrator — what you're working on, deadline, etc."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
              />
              <div className="tabular-nums text-right text-[11px] text-slate-400">
                {reason.length} / 500
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="rounded-full border border-slate-200 bg-white px-5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              ref={sendMag.ref}
              onPointerMove={sendMag.onPointerMove}
              onPointerLeave={sendMag.onPointerLeave}
              type="submit"
              disabled={submitting}
              className="magnetic-btn motion-btn-primary rounded-full bg-[#2563eb] px-6 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-50"
            >
              {submitting ? "Sending…" : "Send request →"}
            </button>
          </div>

          <p className="mt-5 text-center text-[11px] text-slate-400">
            We&apos;ll email your administrator with the details. You should receive a follow-up at{" "}
            <strong className="text-slate-600">your work email</strong>.
          </p>
        </form>
      )}
    </div>
  );
}
