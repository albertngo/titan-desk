"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * One way to save, everywhere on a quote (Albert, 2026-12-11: "Can we also put an autosave on the payout cards. Should it
 * not simply follow the quotes save feature without its own separate one?… same for all the other separate save").
 *
 * The panels that keep their own field on the quote (payout cards and their crew notes, Rooms, Special Instructions, the
 * site sheets, the quote description) save themselves exactly as the editor's Draft does (`Editor.tsx`, 2026-11-05):
 * 4 s after the last change, while online, again 30 s later when offline and straight away when the connection is
 * back. A refusal stops it: a conflict (someone else saved first) until the page is reloaded, anything else until the
 * next edit, so nothing is ever saved over. Leaving the panel or the page, or hiding the tab, saves what is waiting at
 * once. The status line reads like the editor's. Buttons that do more than save (Mark final, Mark reviewed, the
 * sheets' check, Build) stay buttons.
 */

export const AUTOSAVE_AFTER_MS = 4000;
export const AUTOSAVE_RETRY_MS = 30_000;

export type AutosaveResult = { ok: true } | { ok: false; message: string; conflict?: boolean };
export type AutoState = { state: "idle" } | { state: "saving" } | { state: "saved"; at: string } | { state: "offline" } | { state: "paused"; conflict: boolean; message: string; on: string };

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" });

/** The panel's one line, in the editor's words. `idleLabel` is what a clean panel says before anything saves here. */
export function autosaveWords(auto: AutoState, dirty: boolean, idleLabel: string | null = null): string {
  if (auto.state === "saving") return "Saving…";
  if (!dirty) return auto.state === "saved" ? `Saved ${clock(auto.at)}` : (idleLabel ?? "No changes");
  if (auto.state === "offline") return "Offline: saves when you're back online";
  if (auto.state === "paused") return "Not saved: see below";
  return "Unsaved changes";
}

/**
 * `save(value, current)` writes `value` and, on success, updates the panel from what was saved. `current()` says whether
 * the panel still shows exactly that value (nothing typed during the save), so the panel replaces its drafts only then.
 */
export function useAutosave<T>({ value, dirty, save, enabled = true }: { value: T; dirty: boolean; save: (value: T, current: () => boolean) => Promise<AutosaveResult>; enabled?: boolean }) {
  const [auto, setAuto] = useState<AutoState>({ state: "idle" });
  const inFlight = useRef(false);
  const latest = useRef({ value, dirty, save, enabled });
  useEffect(() => {
    latest.current = { value, dirty, save, enabled };
  }, [value, dirty, save, enabled]);
  const key = JSON.stringify(value) ?? "";
  // A conflict holds until reload; any other refusal until the value changes.
  const held = auto.state === "paused" && (auto.conflict || auto.on === key);

  const run = useCallback(async (): Promise<void> => {
    const { value: sent, dirty: d, save: write, enabled: on } = latest.current;
    if (!on || !d || inFlight.current) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return setAuto({ state: "offline" });
    inFlight.current = true;
    setAuto({ state: "saving" });
    let r: AutosaveResult;
    try {
      r = await write(sent, () => latest.current.value === sent);
    } catch {
      inFlight.current = false;
      return setAuto({ state: "offline" });
    }
    inFlight.current = false;
    if (!r.ok) return setAuto({ state: "paused", conflict: Boolean(r.conflict), message: r.message, on: JSON.stringify(sent) ?? "" });
    setAuto({ state: "saved", at: new Date().toISOString() });
  }, []);

  useEffect(() => {
    if (!enabled || !dirty || held || auto.state === "saving") return;
    const t = window.setTimeout(() => void run(), auto.state === "offline" ? AUTOSAVE_RETRY_MS : AUTOSAVE_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [enabled, dirty, key, held, auto.state, run]);

  // Back online: try again straight away.
  useEffect(() => {
    const back = () => setAuto((a) => (a.state === "offline" ? { state: "idle" } : a));
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);

  // Hiding the tab (a phone switching apps) or leaving the panel saves what is waiting now, not in 4 s.
  const heldRef = useRef(held);
  useEffect(() => {
    heldRef.current = held;
  }, [held]);
  useEffect(() => {
    const now = () => {
      if (document.visibilityState === "hidden" && !heldRef.current) void run();
    };
    document.addEventListener("visibilitychange", now);
    return () => {
      document.removeEventListener("visibilitychange", now);
      if (!heldRef.current) void run();
    };
  }, [run]);

  // Leaving the page with something still unsaved: the browser asks first.
  const waiting = enabled && dirty;
  useEffect(() => {
    if (!waiting) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [waiting]);

  /** Save now (before Mark final, Mark reviewed and the like); resolves once it is done. */
  const flush = useCallback(async () => {
    while (inFlight.current) await new Promise((r) => setTimeout(r, 100));
    await run();
  }, [run]);

  return { auto, held, saving: auto.state === "saving", error: auto.state === "paused" ? auto.message : null, flush };
}

/** The status line, in the editor's look: a dot (accent while unsaved) and the words. */
export function AutosaveStatus({ auto, dirty, idleLabel, className = "" }: { auto: AutoState; dirty: boolean; idleLabel?: string | null; className?: string }) {
  return (
    <span className={`status ${dirty ? "Sent" : "Draft"} ${className}`.trim()} role="status">
      {autosaveWords(auto, dirty, idleLabel ?? null)}
    </span>
  );
}
