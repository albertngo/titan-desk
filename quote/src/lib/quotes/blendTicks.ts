"use client";

import { useCallback, useSyncExternalStore } from "react";
import { flipTick } from "./blend";

/**
 * Which options are ticked into blended Financials (Albert, 2026-11-29: "Just a view, this device"; vault
 * `05_decisions/2026-11-29-quote-blended-financials-ticks`): kept in this browser per quote version, never sent anywhere.
 * Every tick and every Financials on the page read the same store, so they move together.
 */

const KEY = (k: string) => `quote-blend:${k}`;
const EMPTY: readonly string[] = Object.freeze([]);
const cache = new Map<string, readonly string[]>();
const listeners = new Map<string, Set<() => void>>();

function read(k: string): readonly string[] {
  const hit = cache.get(k);
  if (hit) return hit;
  let ids: readonly string[] = EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY(k));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) ids = Object.freeze(parsed.filter((x): x is string => typeof x === "string"));
  } catch {
    // Storage unavailable or unreadable: nothing ticked.
  }
  cache.set(k, ids);
  return ids;
}

function write(k: string, ids: readonly string[]) {
  cache.set(k, Object.freeze([...ids]));
  try {
    if (ids.length) window.localStorage.setItem(KEY(k), JSON.stringify(ids));
    else window.localStorage.removeItem(KEY(k));
  } catch {
    // Storage unavailable: the ticks last until the page closes.
  }
  listeners.get(k)?.forEach((f) => f());
}

/** This version's ticked option ids, and a setter for one option. */
/** `rivals` (2026-11-29): the options in the same space, whose ticks a new tick takes off. */
export function useBlendTicks(k: string): [readonly string[], (id: string, on: boolean, rivals?: readonly string[]) => void] {
  const subscribe = useCallback(
    (f: () => void) => {
      const set = listeners.get(k) ?? new Set();
      set.add(f);
      listeners.set(k, set);
      return () => set.delete(f);
    },
    [k],
  );
  const ticked = useSyncExternalStore(subscribe, () => read(k), () => EMPTY);
  const tick = useCallback((id: string, on: boolean, rivals: readonly string[] = []) => write(k, flipTick(read(k), id, on, rivals)), [k]);
  return [ticked, tick];
}
