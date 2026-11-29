interface QaLoader3dProps {
  label?: string;
  sublabel?: string;
  compact?: boolean;
}

export function QaLoader3d({
  label = "Syncing QA Telemetry…",
  sublabel = "Preparing Playwright workspace",
  compact = false,
}: QaLoader3dProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center select-none">
      <div
        className="qa-loader-stage relative flex items-center justify-center"
        style={{ width: compact ? "96px" : "120px", height: compact ? "96px" : "120px" }}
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
      <div className="mt-3 text-sm font-semibold text-slate-900">{label}</div>
      {sublabel && <div className="mt-0.5 text-xs text-slate-500">{sublabel}</div>}
    </div>
  );
}
