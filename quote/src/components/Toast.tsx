"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * "Just letting you know" notes as popups (Albert, 2026-11-29: "Messages with the options push the items too much. This
 * should just be a popup instead. All 'just letting you know' should be a popup"; vault
 * `05_decisions/2026-11-29-quote-notices-as-popups`). They stack in the corner over the page instead of pushing it down,
 * and go by themselves: longer notes stay longer, and a pointer resting on one keeps it. Errors that block a save, and
 * warnings on a line, stay where they are.
 */

/** The corner the popups stack in; one per page. */
export function Toasts({ children }: { children: ReactNode }) {
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {children}
    </div>
  );
}

/** One popup. `onDone` runs when it times out or is closed; give it a `key` that changes with the text to restart it. */
export function Toast({ children, onDone, tone = "info", ms }: { children: ReactNode; onDone: () => void; tone?: "info" | "warn" | "bad"; ms?: number }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // About 6 seconds, longer for a longer note (read at roughly 15 characters a second), never past 15.
  const text = typeof children === "string" ? children : "";
  const wait = ms ?? Math.min(15_000, Math.max(6_000, text.length * 66));
  const start = () => {
    stop();
    timer.current = setTimeout(() => done.current(), wait);
  };
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => {
    timer.current = setTimeout(() => done.current(), wait);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [wait]);

  return (
    <div className={`toast ${tone}`} role="status" onMouseEnter={stop} onMouseLeave={start}>
      <div className="toast-t">{children}</div>
      <button type="button" className="toast-x" onClick={() => done.current()} aria-label="Close">
        ×
      </button>
    </div>
  );
}
