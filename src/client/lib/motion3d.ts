import { useCallback, useRef } from "react";
import { useReducedMotion } from "./settings";

function canHover(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;
}

export function useTilt3d<T extends HTMLElement = HTMLDivElement>(maxDeg = 5) {
  const ref = useRef<T | null>(null);
  const rafRef = useRef(0);
  const reduced = useReducedMotion();

  const onPointerMove = useCallback(
    (e: React.PointerEvent<T>) => {
      if (reduced || !canHover() || e.pointerType === "touch") return;
      const el = ref.current;
      if (!el) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
        const rx = ((0.5 - py) * 2 * maxDeg).toFixed(2);
        const ry = ((px - 0.5) * 2 * maxDeg).toFixed(2);
        el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        el.style.setProperty("--rx", `${rx}deg`);
        el.style.setProperty("--ry", `${ry}deg`);
        el.style.setProperty("--tz", "4px");
        el.style.setProperty("--spot-opacity", "1");
      });
    },
    [maxDeg, reduced],
  );

  const onPointerLeave = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--tz", "0px");
    el.style.setProperty("--spot-opacity", "0");
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}

export function useMagnetic<T extends HTMLElement = HTMLButtonElement>(strength = 4) {
  const ref = useRef<T | null>(null);
  const rafRef = useRef(0);
  const reduced = useReducedMotion();

  const onPointerMove = useCallback(
    (e: React.PointerEvent<T>) => {
      if (reduced || !canHover() || e.pointerType === "touch") return;
      const el = ref.current;
      if (!el) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dx = ((clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * strength;
        const dy = ((clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * strength;
        el.style.setProperty("--mag-x", `${dx.toFixed(1)}px`);
        el.style.setProperty("--mag-y", `${dy.toFixed(1)}px`);
      });
    },
    [strength, reduced],
  );

  const onPointerLeave = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--mag-x", "0px");
    el.style.setProperty("--mag-y", "0px");
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}
