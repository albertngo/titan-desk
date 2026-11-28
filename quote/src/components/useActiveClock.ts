"use client";

import { useEffect, useRef } from "react";
import { IDLE_AFTER_SECONDS } from "@/lib/activity/time";

/**
 * A clock that runs only while someone is actually there (2026-11-28): the page on screen, and a move, scroll, tap or
 * key within the last IDLE_AFTER_SECONDS. `tick()` runs once a second while it runs; `flush(reason)` every
 * `everySeconds` of counted time, and when the page is hidden or closed ("hide"), so what was counted gets reported.
 * Time tracking only; it never touches what the page shows.
 */
export function useActiveClock({ tick, flush, everySeconds, off = false }: { tick: () => void; flush: (reason: "interval" | "hide") => void; everySeconds: number; off?: boolean }) {
  const fns = useRef({ tick, flush });
  useEffect(() => {
    fns.current = { tick, flush };
  });
  useEffect(() => {
    if (off) return;
    let lastInput = Date.now();
    let counted = 0;
    const touch = () => {
      lastInput = Date.now();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || Date.now() - lastInput > IDLE_AFTER_SECONDS * 1000) return;
      fns.current.tick();
      if (++counted % everySeconds === 0) fns.current.flush("interval");
    }, 1000);
    const hide = () => {
      if (document.visibilityState === "hidden") fns.current.flush("hide");
      else touch();
    };
    const gone = () => fns.current.flush("hide");
    const events = ["pointerdown", "pointermove", "keydown", "scroll", "wheel", "touchstart", "input"] as const;
    for (const e of events) window.addEventListener(e, touch, { passive: true, capture: true });
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", gone);
    return () => {
      window.clearInterval(timer);
      for (const e of events) window.removeEventListener(e, touch, { capture: true });
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", gone);
    };
  }, [off, everySeconds]);
}
