import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { meSchema, type meSchema as Me } from "../../shared/schemas";
import { api } from "./api";
import { clearToken, getToken } from "./auth";
import { useNotify } from "./notify";

type User = ReturnType<typeof meSchema.parse>;

interface Session {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => void;
}

const SessionCtx = createContext<Session | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const { push } = useNotify();

  const refresh = async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api("/api/auth/me", meSchema, { onInvalid: push });
      setUser(me);
    } catch {
      setUser(null);
      clearToken();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const value = useMemo<Session>(
    () => ({
      user,
      loading,
      refresh,
      logout: () => {
        clearToken();
        setUser(null);
      },
    }),
    [user, loading],
  );
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession(): Session {
  const ctx = useContext(SessionCtx);
  if (!ctx) throw new Error("SessionProvider missing");
  return ctx;
}

export type { User, Me };
