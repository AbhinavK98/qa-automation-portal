import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../lib/settings";

const BOOT_KEY = "hasBooted";
const WELCOME_EVENT = "qa-portal:welcome";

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
      // Smooth sine ease-in-out so the counter glides instead of snapping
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
      window.clearTimeout(greetingTimer);
      window.clearTimeout(fadeTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [finish, reducedMotion]);

  const firstName = (userName || "Abhinav").split(/[\s@]+/)[0] || "Abhinav";
  const displayName = firstName.charAt(0).toUpperCase() + firstName.slice(1);
  const showCounter = phase === "climbing";

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Skip welcome sequence"
      onClick={finish}
      style={{
        backgroundColor: "var(--bg-canvas)",
        opacity: phase === "fading" ? 0 : 1,
        transform: phase === "fading" ? "translate3d(0, -10px, 0) scale(1.015)" : "translate3d(0, 0, 0) scale(1)",
        transition: "opacity 620ms cubic-bezier(0.22, 1, 0.36, 1), transform 620ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center select-none"
    >
      {/* Stage 1: Smooth Numeric Counter */}
      <div
        className="tabular-nums absolute flex items-baseline"
        style={{
          fontSize: "clamp(3.25rem, 12vw, 5.5rem)",
          fontWeight: 200,
          lineHeight: 1,
          color: "var(--text-primary)",
          opacity: showCounter ? 1 : 0,
          transform: showCounter ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, -16px, 0) scale(0.95)",
          transition: "opacity 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
          pointerEvents: "none",
        }}
      >
        <span>{progress}</span>
        <span
          style={{
            fontSize: "2.2rem",
            marginLeft: "2px",
            color: "var(--text-muted)",
            fontWeight: 300,
          }}
        >
          %
        </span>
      </div>

      {/* Stage 2: Smooth Welcome Back Reveal */}
      <div
        className="text-center"
        style={{
          opacity: phase === "greeting" ? 1 : 0,
          transform: phase === "greeting" ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, 18px, 0) scale(0.97)",
          transition: "opacity 700ms cubic-bezier(0.22, 1, 0.36, 1) 140ms, transform 700ms cubic-bezier(0.22, 1, 0.36, 1) 140ms",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            fontSize: "0.8rem",
            fontWeight: 600,
            letterSpacing: "0.18em",
            color: "var(--text-muted)",
            textTransform: "uppercase",
          }}
        >
          WELCOME BACK
        </div>
        <div
          style={{
            fontSize: "clamp(1.75rem, 6vw, 2.4rem)",
            fontWeight: 500,
            color: "var(--text-primary)",
            marginTop: "8px",
          }}
        >
          {displayName}
        </div>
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
