import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../lib/settings";

const BOOT_KEY = "hasBooted";
const WELCOME_EVENT = "qa-portal:welcome";
const RING_R = 54;
const RING_C = 2 * Math.PI * RING_R;

interface WelcomeSplashProps {
  ready: boolean;
  userName?: string;
  onComplete: () => void;
}

export function WelcomeSplash({ ready, userName, onComplete }: WelcomeSplashProps) {
  const reducedMotion = useReducedMotion();
  const [progress, setProgress] = useState(reducedMotion ? 100 : 0);
  const [phase, setPhase] = useState<"climbing" | "greeting" | "fading">(
    reducedMotion ? "fading" : "climbing",
  );
  const [showHint, setShowHint] = useState(false);
  const doneRef = useRef(false);
  const readyRef = useRef(ready);
  readyRef.current = ready;

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      sessionStorage.setItem(BOOT_KEY, "1");
    } catch {
      /* ignore */
    }
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    if (reducedMotion) {
      const id = requestAnimationFrame(finish);
      return () => cancelAnimationFrame(id);
    }

    const hintTimer = window.setTimeout(() => setShowHint(true), 1400);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === "Escape" || e.key === " ") {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    let raf = 0;
    let greetingTimer = 0;
    let fadeTimer = 0;
    const start = performance.now();
    const climbMs = 2200;

    const tick = (now: number) => {
      if (doneRef.current) return;
      if (document.visibilityState === "hidden") {
        raf = requestAnimationFrame(tick);
        return;
      }
      const elapsed = now - start;
      const t = Math.min(1, elapsed / climbMs);
      const eased = 0.5 - Math.cos(Math.PI * t) / 2;

      if (!readyRef.current) {
        setProgress(Math.min(98, Math.round(eased * 98)));
        raf = requestAnimationFrame(tick);
        return;
      }

      setProgress(Math.round(eased * 100));

      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setPhase("greeting");
        greetingTimer = window.setTimeout(() => {
          setPhase("fading");
          fadeTimer = window.setTimeout(finish, 620);
        }, 1450);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(hintTimer);
      window.clearTimeout(greetingTimer);
      window.clearTimeout(fadeTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [finish, reducedMotion]);

  const firstName = (userName || "Abhinav").split(/[\s@]+/)[0] || "Abhinav";
  const displayName = firstName.charAt(0).toUpperCase() + firstName.slice(1);
  const showCounter = phase === "climbing";
  const dashOffset = RING_C * (1 - progress / 100);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Skip welcome sequence"
      onClick={finish}
      style={{
        backgroundColor: "var(--bg-canvas)",
        opacity: phase === "fading" ? 0 : 1,
        transform: phase === "fading" ? "translate3d(0, -14px, 0) scale(1.02)" : "translate3d(0, 0, 0) scale(1)",
        transition: "opacity 620ms cubic-bezier(0.22, 1, 0.36, 1), transform 620ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden select-none"
    >
      {/* Subtle Ambient Orbs */}
      <div className="login-orb-1 motion-loop pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-blue-500/10 blur-3xl" />
      <div className="login-orb-2 motion-loop pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-indigo-500/10 blur-3xl" />

      {/* Stage 1: Orbital Ring + Numeric Counter */}
      <div
        className="absolute flex flex-col items-center"
        style={{
          opacity: showCounter ? 1 : 0,
          transform: showCounter ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, -18px, 0) scale(0.94)",
          transition: "opacity 540ms cubic-bezier(0.22, 1, 0.36, 1), transform 540ms cubic-bezier(0.22, 1, 0.36, 1)",
          pointerEvents: "none",
        }}
      >
        <div className="relative flex h-40 w-40 items-center justify-center">
          <svg className="h-40 w-40 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r={RING_R} fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
            <circle
              cx="60"
              cy="60"
              r={RING_R}
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={RING_C}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div
            className="tabular-nums absolute flex items-baseline"
            style={{
              fontSize: "clamp(2.5rem, 8vw, 3.5rem)",
              fontWeight: 200,
              lineHeight: 1,
              color: "var(--text-primary)",
            }}
          >
            <span>{progress}</span>
            <span
              style={{
                fontSize: "1.25rem",
                marginLeft: "2px",
                color: "var(--text-muted)",
                fontWeight: 300,
              }}
            >
              %
            </span>
          </div>
        </div>
        <div className="mt-4 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
          QA Automation Portal
        </div>
      </div>

      {/* Stage 2: Masked Editorial Welcome Back Reveal */}
      <div
        className="relative z-10 text-center"
        style={{
          opacity: phase === "greeting" ? 1 : 0,
          transform: phase === "greeting" ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, 20px, 0) scale(0.97)",
          transition: "opacity 700ms cubic-bezier(0.22, 1, 0.36, 1) 140ms, transform 700ms cubic-bezier(0.22, 1, 0.36, 1) 140ms",
          pointerEvents: "none",
        }}
      >
        <div className="mx-auto mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563eb] text-xs font-bold text-white shadow-md">
          QA
        </div>
        <div
          style={{
            fontSize: "0.8rem",
            fontWeight: 600,
            letterSpacing: "0.2em",
            color: "var(--text-muted)",
            textTransform: "uppercase",
          }}
        >
          WELCOME BACK
        </div>
        <div
          style={{
            fontSize: "clamp(1.85rem, 6vw, 2.6rem)",
            fontWeight: 500,
            color: "var(--text-primary)",
            marginTop: "6px",
          }}
        >
          {displayName}
        </div>
      </div>

      {/* Skip Hint */}
      <div
        style={{
          opacity: showHint && phase !== "fading" ? 1 : 0,
          transition: "opacity 400ms ease",
        }}
        className="absolute bottom-8 text-xs text-slate-400"
      >
        Press any key or click to skip
      </div>
    </div>
  );
}

export function shouldShowWelcomeSplash(): boolean {
  try {
    return sessionStorage.getItem(BOOT_KEY) !== "1";
  } catch {
    return false;
  }
}

export function clearBooted(): void {
  try {
    sessionStorage.removeItem(BOOT_KEY);
  } catch {
    /* ignore */
  }
}

export function triggerWelcomeSplash(): void {
  clearBooted();
  window.dispatchEvent(new Event(WELCOME_EVENT));
}

export { WELCOME_EVENT };
