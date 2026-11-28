import { RefreshCw } from "lucide-react";

interface DispatchLoaderProps {
  open: boolean;
  label?: string;
}

export function DispatchLoader({ open, label = "Dispatching workflow…" }: DispatchLoaderProps) {
  if (!open) return null;
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={label}>
      <div className="modal-card">
        <div className="radar-container">
          <div className="radar-circle motion-loop" />
          <div className="radar-circle motion-loop" />
          <div className="radar-circle motion-loop" />
          <div className="radar-center-icon">
            <RefreshCw className="h-4 w-4 animate-spin" />
          </div>
        </div>
        <h2 className="text-base font-semibold text-slate-900">{label}</h2>
        <p className="mt-1.5 text-xs text-slate-500">
          Validating preflight parameters and triggering GitHub Actions…
        </p>
      </div>
    </div>
  );
}
