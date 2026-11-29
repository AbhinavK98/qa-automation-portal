import { cn } from "../lib/cn";

export function StatusBadge({ status }: { status: string }) {
  const norm = status.toLowerCase();
  const isLive = norm === "in_progress" || norm === "queued" || norm === "pending" || norm === "running";
  const isSuccess = norm === "success" || norm === "completed" || norm === "passed";
  const isFailure = norm === "failure" || norm === "failed";
  const isCancelled = norm === "cancelled";

  const tone = isSuccess
    ? "bg-[#f0fdf4] text-[#16a34a] border-[#bbf7d0]"
    : isFailure
      ? "bg-[#fef2f2] text-[#dc2626] border-[#fecaca]"
      : isCancelled
        ? "bg-[#f8fafc] text-[#64748b] border-[#e2e8f0]"
        : "bg-[#eff6ff] text-[#2563eb] border-[#bfdbfe]";

  const label = isFailure
    ? "✕ Failure"
    : isSuccess
      ? "✓ Passed"
      : isCancelled
        ? "✕ Cancelled"
        : status;

  return (
    <span
      className={cn(
        "ui-badge-pop inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        tone,
        /* Stops pulsing when status is terminal so completed runs never look live */
        isLive && "motion-badge-live motion-loop",
      )}
    >
      {isLive && <span className="h-1.5 w-1.5 rounded-full bg-[#2563eb]" />}
      {label}
    </span>
  );
}
