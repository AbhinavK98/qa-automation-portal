import { QaLoader3d } from "./QaLoader3d";

interface DispatchLoaderProps {
  open: boolean;
  label?: string;
  sublabel?: string;
}

export function DispatchLoader({
  open,
  label = "Dispatching workflow…",
  sublabel = "Validating preflight parameters and triggering GitHub Actions…",
}: DispatchLoaderProps) {
  if (!open) return null;
  return (
    <div className="modal-overlay modal-backdrop-enter" role="dialog" aria-modal="true" aria-label={label}>
      <div className="modal-card specular-card">
        <QaLoader3d label={label} sublabel={sublabel} />
      </div>
    </div>
  );
}
