import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface Notice {
  id: number;
  message: string;
}

interface NotifyState {
  notices: Notice[];
  push: (message: string) => void;
  dismiss: (id: number) => void;
}

const NotifyCtx = createContext<NotifyState | undefined>(undefined);

let seq = 1;

export function NotifyProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const push = useCallback((message: string) => {
    const id = seq++;
    setNotices((n) => [...n, { id, message }]);
  }, []);
  const dismiss = useCallback((id: number) => {
    setNotices((n) => n.filter((x) => x.id !== id));
  }, []);
  const value = useMemo(() => ({ notices, push, dismiss }), [notices, push, dismiss]);
  return <NotifyCtx.Provider value={value}>{children}</NotifyCtx.Provider>;
}

export function useNotify(): NotifyState {
  const ctx = useContext(NotifyCtx);
  if (!ctx) throw new Error("NotifyProvider missing");
  return ctx;
}

export function ErrorBar() {
  const { notices, dismiss } = useNotify();
  if (!notices.length) return null;
  return (
    <div className="fixed top-3 right-3 z-50 flex w-[min(420px,calc(100vw-1.5rem))] flex-col gap-2">
      {notices.map((n) => (
        <div
          key={n.id}
          className="motion-toast-in flex items-start justify-between gap-3 rounded-md border border-red-900/70 bg-red-950/90 px-3 py-2 text-sm text-red-100 shadow-lg"
        >
          <p>{n.message}</p>
          <button type="button" className="text-red-200 hover:text-white" onClick={() => dismiss(n.id)}>
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
