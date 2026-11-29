import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useReducedMotion } from "../lib/settings";

interface QaLoader3dProps {
  label?: string;
  sublabel?: string;
  compact?: boolean;
  steps?: string[];
}

const DEFAULT_STEPS = ["Init", "Specs", "Execute", "Verify"];

export function QaLoader3d({
  label = "Syncing QA Telemetry…",
  sublabel = "Preparing Playwright workspace",
  compact = false,
  steps = DEFAULT_STEPS,
}: QaLoader3dProps) {
  const reduced = useReducedMotion();
  const [progress, setProgress] = useState(reduced ? 78 : 12);

  useEffect(() => {
    if (reduced) {
      setProgress(78);
      return;
    }

    setProgress(12);
    const intervalMs = compact ? 55 : 110;
    const stepSize = compact ? 9 : 4;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 96) return 96;
        const delta = prev < 55 ? stepSize : prev < 82 ? Math.max(2, Math.floor(stepSize / 2)) : 1;
        return Math.min(96, prev + delta);
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [compact, reduced, label]);

  const totalSteps = steps.length;
  const activeStepIndex = Math.min(
    totalSteps - 1,
    Math.floor((progress / 100) * totalSteps)
  );
  const totalChecks = 24;
  const completedChecks = Math.min(
    totalChecks,
    Math.max(1, Math.round((progress / 100) * totalChecks))
  );

  return (
    <div className="flex flex-col items-center justify-center text-center select-none w-full max-w-[340px] px-2">
      <div
        className="qa-loader-stage relative flex items-center justify-center"
        style={{ width: compact ? "92px" : "116px", height: compact ? "92px" : "116px" }}
      >
        <div className="qa-orbit-a motion-loop" />
        <div className="qa-orbit-b motion-loop" />
        <div className="qa-cube motion-loop">
          <div className="qa-cube-face qa-cube-front">QA</div>
          <div className="qa-cube-face qa-cube-back">✓</div>
          <div className="qa-cube-face qa-cube-right">E2E</div>
          <div className="qa-cube-face qa-cube-left">CI</div>
          <div className="qa-cube-face qa-cube-top">⚡</div>
          <div className="qa-cube-face qa-cube-bottom">◎</div>
        </div>
      </div>

      {/* Live Numeric Readout */}
      <div className="mt-3 flex items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/90 px-2.5 py-0.5 font-mono text-xs font-semibold text-blue-700 tabular-nums shadow-xs">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-pulse" />
          {String(progress).padStart(2, "0")}%
        </span>
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white/90 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 tabular-nums">
          Checks {String(completedChecks).padStart(2, "0")}/{totalChecks}
        </span>
        {!compact && (
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50/90 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 tabular-nums">
            Step {activeStepIndex + 1}/{totalSteps}
          </span>
        )}
      </div>

      <div className="mt-2.5 text-sm font-semibold text-slate-900">{label}</div>
      {sublabel && <div className="mt-0.5 text-xs text-slate-500">{sublabel}</div>}

      {/* QA Pipeline Stepper */}
      <div className="mt-3.5 w-full">
        <div className="relative flex items-center justify-between">
          {/* Background track */}
          <div className="absolute left-3 right-3 top-3 h-0.5 bg-slate-200 rounded-full" />
          {/* GPU-composited active fill */}
          <div
            className="absolute left-3 right-3 top-3 h-0.5 bg-blue-600 rounded-full origin-left transition-transform duration-200 ease-out"
            style={{
              transform: `scaleX(${Math.max(0.05, activeStepIndex / Math.max(1, totalSteps - 1))})`,
            }}
          />

          {steps.map((step, idx) => {
            const isDone = idx < activeStepIndex;
            const isActive = idx === activeStepIndex;

            return (
              <div key={step} className="relative z-10 flex flex-col items-center gap-1">
                <div
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-mono font-semibold transition-colors duration-200 ${
                    isDone
                      ? "bg-blue-600 text-white shadow-xs"
                      : isActive
                        ? "border-2 border-blue-600 bg-white text-blue-700 shadow-sm ring-4 ring-blue-100"
                        : "border border-slate-200 bg-white text-slate-400"
                  }`}
                >
                  {isDone ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : idx + 1}
                </div>
                <span
                  className={`text-[10px] font-medium tracking-tight ${
                    isDone || isActive ? "text-slate-800 font-semibold" : "text-slate-400"
                  }`}
                >
                  {step}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
