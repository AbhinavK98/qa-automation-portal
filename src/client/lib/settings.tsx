import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const PREFS_KEY = "portal_prefs";

export interface PortalSettings {
  dateFormat: string;
  timezone: string;
  density: string;
  reduceMotion: boolean;
}

const DEFAULT_SETTINGS: PortalSettings = {
  dateFormat: "ISO",
  timezone: "UTC",
  density: "comfortable",
  reduceMotion: false,
};

function loadStoredSettings(): PortalSettings {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PortalSettings>;
    return {
      dateFormat: parsed.dateFormat ?? DEFAULT_SETTINGS.dateFormat,
      timezone: parsed.timezone ?? DEFAULT_SETTINGS.timezone,
      density: parsed.density ?? DEFAULT_SETTINGS.density,
      reduceMotion: Boolean(parsed.reduceMotion),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface SettingsContextValue {
  settings: PortalSettings;
  updateSettings: (patch: Partial<PortalSettings>) => void;
  saveSettings: (next: PortalSettings) => void;
}

const SettingsCtx = createContext<SettingsContextValue | undefined>(undefined);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PortalSettings>(loadStoredSettings);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.reduceMotion) {
      root.setAttribute("data-reduce-motion", "true");
    } else {
      root.removeAttribute("data-reduce-motion");
    }
  }, [settings.reduceMotion]);

  useEffect(() => {
    const syncVisibility = () => {
      if (document.visibilityState === "hidden") {
        document.documentElement.setAttribute("data-tab-hidden", "true");
      } else {
        document.documentElement.removeAttribute("data-tab-hidden");
      }
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  const saveSettings = useCallback((next: PortalSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const updateSettings = useCallback((patch: Partial<PortalSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ settings, updateSettings, saveSettings }),
    [settings, updateSettings, saveSettings],
  );

  return <SettingsCtx.Provider value={value}>{children}</SettingsCtx.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsCtx);
  if (!ctx) throw new Error("SettingsProvider missing");
  return ctx;
}

export function useReducedMotion(): boolean {
  const ctx = useContext(SettingsCtx);
  const appReduce = ctx?.settings.reduceMotion ?? false;
  const [osReduce, setOsReduce] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setOsReduce(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return appReduce || osReduce;
}
