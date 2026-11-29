import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  FolderKanban,
  Mail,
  Send,
  Shield,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { z } from "zod";
import { accessRequestSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { useMagnetic, useTilt3d } from "../lib/motion3d";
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
  const [receipt, setReceipt] = useState<{ requestId?: string; emailSent?: boolean }>({});
  const sendMag = useMagnetic<HTMLButtonElement>(4);
  const stageTilt = useTilt3d<HTMLDivElement>(6);

  useEffect(() => {
    void api("/api/public/projects", publicProjectsSchema, { onInvalid: push }).then((res) => {
      setProjects(res.projects);
      setTargetProject(res.projects[0]?.id ?? "");
    });
  }, [push]);

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const isNameValid = name.trim().length >= 2;
  const isBeneficiaryValid =
    forSelf || (beneficiaryName.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(beneficiaryEmail.trim()));

  const completionPct = useMemo(() => {
    let score = 25; // requestType + forSelf selected by default
    if (isNameValid) score += 25;
    if (isEmailValid) score += 25;
    if (forSelf ? reason.trim().length > 0 || Boolean(targetProject) : isBeneficiaryValid) {
      score += 25;
    }
    return Math.min(100, score);
  }, [isNameValid, isEmailValid, forSelf, reason, targetProject, isBeneficiaryValid]);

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
      const res = await api(
        "/api/public/access-requests",
        z.object({ ok: z.boolean(), requestId: z.string().optional(), emailSent: z.boolean().optional() }).passthrough(),
        {
          method: "POST",
          body: JSON.stringify(payload),
          onInvalid: push,
        },
      );
      setReceipt({ requestId: res.requestId, emailSent: res.emailSent });
      setDone(true);
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to submit request");
    } finally {
      setSubmitting(false);
    }
  }

  const envelopeClosed = submitting || done;
  const selectedProjectLabel =
    projects.find((p) => p.id === targetProject)?.name ?? (targetProject || "All Projects");

  return (
    <div
      className="hero-ambient-stage stage-3d-wrap flex min-h-screen flex-col items-center justify-center p-4 sm:p-6"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <ErrorBar />

      <div
        style={{ "--card-index": 0 } as CSSProperties}
        className="enterprise-card specular-card motion-card-enter relative z-10 mb-5 flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-600"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#2563eb] text-[10px] font-bold text-white">
          QA
        </span>
        <span>Self-Hosted Enterprise</span>
      </div>

      <div
        style={{ "--card-index": 1 } as CSSProperties}
        className="enterprise-card-elevated motion-card-enter relative z-10 grid w-full max-w-[960px] overflow-hidden lg:grid-cols-[360px_1fr]"
      >
        {/* Left QArea-Style Animated Vector & Envelope Stage */}
        <div
          ref={stageTilt.ref}
          onPointerMove={stageTilt.onPointerMove}
          onPointerLeave={stageTilt.onPointerLeave}
          className="tilt-card relative flex flex-col justify-between overflow-hidden border-b border-slate-200/80 bg-gradient-to-br from-[#eff6ff] via-[#f8fafc] to-[#eef2ff] p-6 sm:p-8 lg:border-b-0 lg:border-r"
        >
          {/* Geometric background stroke rings */}
          <svg
            aria-hidden="true"
            className="qarea-ring-spin pointer-events-none absolute -right-20 -top-20 h-64 w-64 text-blue-500/15"
            viewBox="0 0 200 200"
            fill="none"
          >
            <circle cx="100" cy="100" r="88" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 8" />
            <circle cx="100" cy="100" r="64" stroke="currentColor" strokeWidth="1" strokeDasharray="3 6" />
          </svg>

          <div className="relative z-10">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#2563eb] shadow-xs">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Access Dispatch</span>
            </div>
            <h2 className="mt-3 text-lg font-bold tracking-tight text-slate-900">
              {done ? "Dispatch complete" : "Live request preview"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {done
                ? "Your entry is recorded in Firestore and routed to the portal administrator."
                : "Watch your access packet assemble in real time before sending."}
            </p>
          </div>

          {/* Animated SVG Envelope + Sliding Letter */}
          <div className="relative z-10 my-6 flex items-center justify-center">
            <div className="qarea-envelope-float relative flex h-44 w-56 items-center justify-center">
              <svg viewBox="0 0 220 170" className="h-full w-full drop-shadow-sm" fill="none">
                {/* Envelope Back */}
                <rect x="20" y="54" width="180" height="102" rx="12" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />

                {/* Sliding Letter inside envelope */}
                <g
                  className="qarea-envelope-letter"
                  style={{
                    transform: envelopeClosed ? "translateY(18px)" : "translateY(-14px)",
                    opacity: done ? 0.92 : 1,
                  }}
                >
                  <rect x="34" y="28" width="152" height="90" rx="8" fill="#f8fafc" stroke="#2563eb" strokeWidth="1.75" />
                  <line x1="48" y1="46" x2="112" y2="46" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
                  <line
                    x1="48"
                    y1="60"
                    x2={isNameValid ? "158" : "126"}
                    y2="60"
                    stroke={isNameValid ? "#16a34a" : "#cbd5e1"}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1="48"
                    y1="72"
                    x2={isEmailValid ? "148" : "102"}
                    y2="72"
                    stroke={isEmailValid ? "#16a34a" : "#cbd5e1"}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <rect x="48" y="84" width="54" height="14" rx="7" fill="#eff6ff" stroke="#93c5fd" strokeWidth="1" />
                </g>

                {/* Envelope Front Fold */}
                <path
                  d="M20 64 L110 116 L200 64 L200 144 C200 150.6 194.6 156 188 156 L32 156 C25.4 156 20 150.6 20 144 Z"
                  fill="#ffffff"
                  stroke="#cbd5e1"
                  strokeWidth="2"
                />

                {/* Top Flap */}
                <path
                  className="qarea-envelope-flap"
                  style={{
                    transform: envelopeClosed ? "rotateX(0deg)" : "rotateX(165deg)",
                  }}
                  d="M22 56 L110 108 L198 56"
                  fill="#eff6ff"
                  stroke="#93c5fd"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>

              {done && (
                <div className="qarea-plane-launch absolute -right-2 -top-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#16a34a] text-white shadow-md ring-4 ring-white">
                  <Check className="h-5 w-5 stroke-[2.5]" />
                </div>
              )}
            </div>
          </div>

          {/* Live Packet Summary + Progress Bar */}
          <div className="relative z-10 space-y-3 rounded-xl border border-slate-200/90 bg-white/90 p-3.5 text-xs shadow-xs backdrop-blur-xs">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Packet Readiness</span>
              <span className="font-mono text-[#2563eb] tabular-nums">{done ? 100 : completionPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full origin-left rounded-full bg-gradient-to-r from-[#2563eb] to-[#4f46e5] transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${(done ? 100 : completionPct) / 100})` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
              <div>
                <div className="text-slate-400">Scope</div>
                <div className="truncate font-semibold text-slate-800">
                  {requestType === "ADMIN" ? "Administrator" : selectedProjectLabel}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Requester</div>
                <div className="truncate font-semibold text-slate-800">{name.trim() || "Awaiting name…"}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Interactive Form / Confirmation */}
        {done ? (
          <div className="flex flex-col items-center justify-center p-8 text-center sm:p-12">
            <div className="qarea-plane-launch flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f0fdf4] text-[#16a34a] ring-1 ring-emerald-200">
              <Mail className="h-7 w-7" />
            </div>
            <h1 className="mt-5 text-2xl font-bold text-slate-900">Request dispatched</h1>
            <p className="mt-2 max-w-md text-sm text-slate-500">
              We&apos;ve logged your request and notified the administrator. You&apos;ll receive a follow-up at{" "}
              <strong className="text-slate-700">{email}</strong>.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
              {receipt.requestId && (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-slate-600">
                  ID: {receipt.requestId}
                </span>
              )}
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
                ✓ Saved in Firestore
              </span>
              <span
                className={cn(
                  "rounded-full border px-3 py-1 font-medium",
                  receipt.emailSent
                    ? "border-blue-200 bg-blue-50 text-blue-700"
                    : "border-amber-200 bg-amber-50 text-amber-700",
                )}
              >
                {receipt.emailSent ? "✓ Email notification sent" : "Queued for admin review"}
              </span>
            </div>

            <Link
              to="/login"
              className="motion-btn-primary mt-7 inline-flex items-center gap-2 rounded-full bg-[#2563eb] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#1d4ed8]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="p-6 sm:p-9">
            <div className="qarea-section-stagger" style={{ "--stagger": 0 } as CSSProperties}>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </Link>

              <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">Request portal access</h1>
              <p className="mt-1 text-sm text-slate-500">
                Submit this short form — it records your request in Firestore and emails the administrator immediately.
              </p>
            </div>

            {/* WHAT ARE YOU REQUESTING? */}
            <div className="qarea-section-stagger mt-6" style={{ "--stagger": 1 } as CSSProperties}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                1. What are you requesting?
              </div>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRequestType("PROJECT")}
                  className={cn(
                    "category-tile rounded-xl border p-3.5 text-left transition-all duration-200",
                    requestType === "PROJECT"
                      ? "border-[#2563eb] bg-[#eff6ff] shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <FolderKanban className={cn("h-4 w-4", requestType === "PROJECT" ? "text-[#2563eb]" : "text-slate-400")} />
                      Project access
                    </div>
                    <span
                      className={cn(
                        "h-3.5 w-3.5 rounded-full border-4 transition-colors",
                        requestType === "PROJECT" ? "border-[#2563eb] bg-white" : "border-slate-300",
                      )}
                    />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">Sent to the project&apos;s administrator</div>
                </button>

                <button
                  type="button"
                  onClick={() => setRequestType("ADMIN")}
                  className={cn(
                    "category-tile rounded-xl border p-3.5 text-left transition-all duration-200",
                    requestType === "ADMIN"
                      ? "border-[#2563eb] bg-[#eff6ff] shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Shield className={cn("h-4 w-4", requestType === "ADMIN" ? "text-[#2563eb]" : "text-slate-400")} />
                      Become an admin
                    </div>
                    <span
                      className={cn(
                        "h-3.5 w-3.5 rounded-full border-4 transition-colors",
                        requestType === "ADMIN" ? "border-[#2563eb] bg-white" : "border-slate-300",
                      )}
                    />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">Sent to the super-administrator</div>
                </button>
              </div>
            </div>

            {/* WHO NEEDS ACCESS? */}
            <div className="qarea-section-stagger mt-5" style={{ "--stagger": 2 } as CSSProperties}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                2. Who needs access?
              </div>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setForSelf(true)}
                  className={cn(
                    "category-tile rounded-xl border p-3.5 text-left transition-all duration-200",
                    forSelf
                      ? "border-[#2563eb] bg-[#eff6ff] shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <User className={cn("h-4 w-4", forSelf ? "text-[#2563eb]" : "text-slate-400")} />
                      Me
                    </div>
                    <span
                      className={cn(
                        "h-3.5 w-3.5 rounded-full border-4 transition-colors",
                        forSelf ? "border-[#2563eb] bg-white" : "border-slate-300",
                      )}
                    />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">Requesting for myself</div>
                </button>

                <button
                  type="button"
                  onClick={() => setForSelf(false)}
                  className={cn(
                    "category-tile rounded-xl border p-3.5 text-left transition-all duration-200",
                    !forSelf
                      ? "border-[#2563eb] bg-[#eff6ff] shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Users className={cn("h-4 w-4", !forSelf ? "text-[#2563eb]" : "text-slate-400")} />
                      Someone else
                    </div>
                    <span
                      className={cn(
                        "h-3.5 w-3.5 rounded-full border-4 transition-colors",
                        !forSelf ? "border-[#2563eb] bg-white" : "border-slate-300",
                      )}
                    />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">On behalf of a colleague</div>
                </button>
              </div>
            </div>

            {/* YOUR DETAILS */}
            <div className="qarea-section-stagger mt-5" style={{ "--stagger": 3 } as CSSProperties}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                3. Your details
              </div>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-700">
                  <span className="flex items-center justify-between">
                    <span>Full name</span>
                    {isNameValid && <Check className="h-3.5 w-3.5 text-[#16a34a]" />}
                  </span>
                  <div className="qarea-input-wrap mt-1">
                    <input
                      required
                      placeholder="Jane Doe"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500"
                    />
                    <span className="qarea-input-bar" />
                  </div>
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  <span className="flex items-center justify-between">
                    <span>Work email</span>
                    {isEmailValid && <Check className="h-3.5 w-3.5 text-[#16a34a]" />}
                  </span>
                  <div className="qarea-input-wrap mt-1">
                    <input
                      required
                      type="email"
                      placeholder="jane.doe@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500"
                    />
                    <span className="qarea-input-bar" />
                  </div>
                </label>
              </div>
            </div>

            {!forSelf && (
              <div className="qarea-section-stagger mt-4 grid gap-3 sm:grid-cols-2" style={{ "--stagger": 0 } as CSSProperties}>
                <label className="block text-xs font-medium text-slate-700">
                  Colleague&apos;s name
                  <div className="qarea-input-wrap mt-1">
                    <input
                      placeholder="Alex Smith"
                      value={beneficiaryName}
                      onChange={(e) => setBeneficiaryName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500"
                    />
                    <span className="qarea-input-bar" />
                  </div>
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Colleague&apos;s work email
                  <div className="qarea-input-wrap mt-1">
                    <input
                      type="email"
                      placeholder="alex.smith@company.com"
                      value={beneficiaryEmail}
                      onChange={(e) => setBeneficiaryEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500"
                    />
                    <span className="qarea-input-bar" />
                  </div>
                </label>
              </div>
            )}

            {/* WHICH PROJECT? */}
            {requestType === "PROJECT" && (
              <div className="qarea-section-stagger mt-5" style={{ "--stagger": 4 } as CSSProperties}>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  4. Which project?
                </div>
                <label className="mt-2 block text-xs font-medium text-slate-700">
                  Project
                  <div className="qarea-input-wrap mt-1">
                    <select
                      value={targetProject}
                      onChange={(e) => setTargetProject(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.id})
                        </option>
                      ))}
                    </select>
                    <span className="qarea-input-bar" />
                  </div>
                </label>
              </div>
            )}

            {/* WHY DO YOU NEED ACCESS? */}
            <div className="qarea-section-stagger mt-5" style={{ "--stagger": 5 } as CSSProperties}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {requestType === "PROJECT" ? "5." : "4."} Why do you need access?{" "}
                <span className="font-normal normal-case">(optional)</span>
              </div>
              <div className="qarea-input-wrap relative mt-2">
                <textarea
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="A short note for the administrator — what you're working on, deadline, etc."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500"
                />
                <span className="qarea-input-bar" />
              </div>
              <div className="mt-1 text-right text-[11px] text-slate-400 tabular-nums">
                {reason.length} / 500
              </div>
            </div>

            <div
              className="qarea-section-stagger mt-6 flex items-center justify-end gap-3"
              style={{ "--stagger": 6 } as CSSProperties}
            >
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                ref={sendMag.ref}
                onPointerMove={sendMag.onPointerMove}
                onPointerLeave={sendMag.onPointerLeave}
                type="submit"
                disabled={submitting}
                className="magnetic-btn motion-btn-primary inline-flex items-center gap-2 rounded-full bg-[#2563eb] px-6 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#1d4ed8] disabled:opacity-50"
              >
                <Send className={cn("h-3.5 w-3.5 transition-transform", submitting && "translate-x-0.5 -translate-y-0.5")} />
                <span>{submitting ? "Dispatching…" : "Send request"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
