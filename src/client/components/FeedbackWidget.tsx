import { useCallback, useEffect, useState } from "react";
import { Paperclip, RefreshCw, Star, X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { z } from "zod";
import {
  feedbackListSchema,
  feedbackRatingSchema,
  feedbackSchema,
} from "../../shared/schemas";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { useNotify } from "../lib/notify";

type Tab = "new" | "review" | "submissions";
type Priority = "Low" | "Medium" | "High" | "Critical";

const CATEGORIES = [
  { id: "Bug report", label: "BUG REPORT", icon: "🐞" },
  { id: "Feature request", label: "IDEA / FEATURE REQUEST", icon: "✨" },
  { id: "General", label: "GENERAL FEEDBACK", icon: "💬" },
  { id: "UI/UX", label: "UI / UX ISSUE", icon: "🎨" },
  { id: "Performance", label: "PERFORMANCE ISSUE", icon: "⚡" },
  { id: "Question", label: "QUESTION / NEED HELP", icon: "❓" },
  { id: "Praise", label: "PRAISE / COMPLIMENT", icon: "🎉" },
] as const;

const PRIORITIES: { id: Priority; dot: string }[] = [
  { id: "Low", dot: "bg-slate-400" },
  { id: "Medium", dot: "bg-amber-400" },
  { id: "High", dot: "bg-red-500" },
  { id: "Critical", dot: "bg-rose-700" },
];

function routeLabel(pathname: string): string {
  const clean = pathname.replace(/^\//, "");
  if (!clean) return "Summary";
  return clean
    .split("/")
    .map((seg) => seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, " "))
    .join(" · ");
}

interface FeedbackWidgetProps {
  open: boolean;
  onClose: () => void;
}

export function FeedbackWidget({ open, onClose }: FeedbackWidgetProps) {
  const { push } = useNotify();
  const location = useLocation();
  const [tab, setTab] = useState<Tab>("new");
  const [category, setCategory] = useState<string>("Feature request");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [wantsEmail, setWantsEmail] = useState(false);
  const [screenshotKey, setScreenshotKey] = useState<string | undefined>();
  const [fileName, setFileName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [myRating, setMyRating] = useState<number>(0);
  const [hoverStar, setHoverStar] = useState<number>(0);
  const [ratingUpdatedAt, setRatingUpdatedAt] = useState<string | null>(null);
  const [ratingSaved, setRatingSaved] = useState(false);

  const [submissions, setSubmissions] = useState<ReturnType<typeof feedbackListSchema.parse>["items"]>([]);
  const [loadingMine, setLoadingMine] = useState(false);
  const [closing, setClosing] = useState(false);

  const handleClose = useCallback(() => {
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 150);
  }, [onClose]);

  const loadMine = useCallback(async () => {
    setLoadingMine(true);
    try {
      const res = await api("/api/feedback/mine", feedbackListSchema, { onInvalid: push });
      setSubmissions(res.items);
    } finally {
      setLoadingMine(false);
    }
  }, [push]);

  const loadRating = useCallback(async () => {
    const res = await api("/api/feedback/rating", feedbackRatingSchema, { onInvalid: push });
    if (res.myRating) setMyRating(res.myRating);
    if (res.updatedAt) setRatingUpdatedAt(res.updatedAt);
  }, [push]);

  useEffect(() => {
    if (!open) return;
    setClosing(false);
    void loadMine();
    void loadRating();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loadMine, loadRating, handleClose]);

  if (!open) return null;

  const pageContext = routeLabel(location.pathname);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      push("Screenshot must be under 5 MB");
      return;
    }
    try {
      const presigned = await api(
        "/api/feedback/attachment-url",
        z.object({ key: z.string(), url: z.string() }).passthrough(),
        { method: "POST", onInvalid: push },
      );
      setScreenshotKey(presigned.key);
      setFileName(file.name);
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to prepare attachment");
    }
  }

  async function submitFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) {
      push("Please enter a message");
      return;
    }
    setSubmitting(true);
    try {
      await api("/api/feedback", feedbackSchema, {
        method: "POST",
        body: JSON.stringify({
          note: message.trim(),
          category,
          priority,
          pageRoute: pageContext,
          userAgent: navigator.userAgent,
          wantsEmailFollowup: wantsEmail,
          screenshotKey,
          rating: myRating || 5,
        }),
        onInvalid: push,
      });
      setMessage("");
      setScreenshotKey(undefined);
      setFileName("");
      setWantsEmail(false);
      await loadMine();
      setTab("submissions");
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to send feedback");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveStarRating(stars: number) {
    setMyRating(stars);
    try {
      const res = await api("/api/feedback/rating", feedbackRatingSchema, {
        method: "POST",
        body: JSON.stringify({ rating: stars }),
        onInvalid: push,
      });
      setRatingUpdatedAt(res.updatedAt ?? new Date().toISOString());
      setRatingSaved(true);
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to save rating");
    }
  }

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm",
        closing ? "modal-backdrop-exit" : "modal-backdrop-enter",
      )}
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Feedback modal"
    >
      <div
        className={cn(
          "w-full max-w-[460px] overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-2xl",
          closing ? "modal-card-exit" : "modal-card-float",
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Strip */}
        <div className="h-1 w-full bg-gradient-to-r from-[#2563eb] via-[#4f46e5] to-[#0ea5e9]" />

        {/* Tabs Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 pt-3 sm:px-5">
          <div className="flex gap-3 overflow-x-auto text-xs font-medium sm:gap-5">
            {(
              [
                { id: "new", label: "New feedback" },
                { id: "review", label: "App review" },
                { id: "submissions", label: `My submissions (${submissions.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "min-h-[40px] shrink-0 border-b-2 pb-2.5 transition-colors",
                  tab === t.id
                    ? "border-[#2563eb] font-semibold text-[#2563eb]"
                    : "border-transparent text-slate-500 hover:text-slate-800",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="mb-1 inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab 1: New feedback */}
        {tab === "new" && (
          <form key="tab-new" onSubmit={(e) => void submitFeedback(e)} className="tab-content-enter max-h-[80vh] space-y-4 overflow-y-auto p-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Send feedback</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Spotted a bug, have an idea, or just want to say something? Let us know — we&apos;ll link it to the page you&apos;re on.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="font-semibold uppercase tracking-wider text-slate-400">REPORTING FROM </span>
              <strong className="text-slate-800">{pageContext}</strong>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                WHAT KIND OF FEEDBACK IS THIS?
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {CATEGORIES.map((c) => {
                  const active = category === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={cn(
                        "category-tile rounded-lg border px-3 py-2 text-center text-[11px] font-semibold tracking-wide",
                        active
                          ? "border-[#2563eb] bg-[#eff6ff] text-[#2563eb]"
                          : "border-slate-200 bg-white text-slate-600",
                      )}
                    >
                      <div className="text-sm">{c.icon}</div>
                      <div className="mt-0.5">{c.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                MESSAGE
              </div>
              <textarea
                rows={3}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="What would make this better? The wilder the idea, the better..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-blue-500"
              />
              <div className="tabular-nums text-right text-[11px] text-slate-400">
                {message.length} / 2000
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                PRIORITY <span className="font-normal normal-case">(optional)</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {PRIORITIES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPriority(p.id)}
                    className={cn(
                      "ui-pill inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                      priority === p.id
                        ? "ui-pill-active border-[#2563eb] bg-[#eff6ff] text-[#2563eb]"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    <span className={cn("h-2 w-2 rounded-full", p.dot)} />
                    {p.id}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Screenshot <span className="font-normal normal-case">(optional, up to 5MB)</span>
              </div>
              <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Paperclip className="h-3.5 w-3.5" />
                {fileName || "Attach a screenshot"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFile(e.target.files?.[0])}
                />
              </label>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={wantsEmail}
                onChange={(e) => setWantsEmail(e.target.checked)}
              />
              I&apos;d like someone to email me about this feedback
            </label>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="motion-btn-primary rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-50"
              >
                {submitting ? "Sending…" : "Send feedback →"}
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: App review */}
        {tab === "review" && (
          <div key="tab-review" className="tab-content-enter space-y-4 p-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Your app review</h2>
              <p className="mt-1 text-xs text-slate-500">
                {ratingSaved
                  ? "Thanks — your review has been saved. You can update it anytime."
                  : "How has your experience with QA Automation Portal been so far?"}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-xs font-medium text-slate-600">Overall rating</div>
              <div className="mt-2 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = star <= (hoverStar || myRating);
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverStar(star)}
                      onMouseLeave={() => setHoverStar(0)}
                      onClick={() => void saveStarRating(star)}
                      className="rounded p-0.5 transition-transform hover:scale-110"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={cn(
                          "h-6 w-6",
                          filled ? "fill-amber-400 text-amber-400" : "text-slate-300",
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {ratingUpdatedAt && (
              <div className="text-[11px] text-slate-400">
                Submitted {new Date(ratingUpdatedAt).toLocaleDateString()}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="motion-btn-primary rounded-lg bg-[#2563eb] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: My submissions */}
        {tab === "submissions" && (
          <div key="tab-submissions" className="tab-content-enter space-y-4 p-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Your feedback</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Everything you&apos;ve sent us, with its current status.
              </p>
            </div>

            <div className="max-h-64 space-y-2.5 overflow-y-auto">
              {submissions.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700">
                      {item.category}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-semibold",
                        item.status === "RESOLVED"
                          ? "bg-[#f0fdf4] text-[#16a34a]"
                          : item.status === "REVIEWED"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-[#eff6ff] text-[#2563eb]",
                      )}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-800">{item.note}</p>
                  <div className="mt-1.5 text-[11px] text-slate-400">
                    {new Date(item.createdAt).toLocaleDateString()}
                    {item.pageRoute ? ` · ${item.pageRoute}` : ""}
                  </div>
                  {item.resolvedAt && (
                    <div className="mt-1 text-[11px] font-medium text-[#16a34a]">
                      ✓ Resolved · {new Date(item.resolvedAt).toLocaleDateString()}
                    </div>
                  )}
                </div>
              ))}
              {!submissions.length && (
                <p className="py-6 text-center text-xs text-slate-400">No submissions yet.</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => void loadMine()}
                disabled={loadingMine}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", loadingMine && "animate-spin")} />
                Refresh
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="motion-btn-primary rounded-lg bg-[#2563eb] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
