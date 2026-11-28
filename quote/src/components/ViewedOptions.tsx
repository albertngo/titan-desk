"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/**
 * Which option the customer is looking at in each Part (Albert, 2026-11-28: "The option they're viewing for flooring and
 * the option they're viewing for stairs are also selected at the bottom for the payment schedule"). The option tabs
 * (`OptionSwitcher`) and "Choose your flooring" (`FlooringChoices`) say what is on screen; the Accept panel and the
 * schedule at the end (`PlanAtEnd`) follow it, so scrolling down shows the schedule for what was being looked at. A pick
 * made at the bottom stands until the customer looks at another option in that Part.
 *
 * Holds option indexes only, no figure. Outside the provider (a page with one option) nothing reports and nothing follows.
 */

type Ctx = {
  /** The option index on screen, per Part. */
  viewed: Record<string, number>;
  /** An option was put on screen. */
  view: (index: number) => void;
  /** The flooring picked inside an option offered in several (keyed by its first member), so its tab shows that one. */
  choose: (first: number, index: number) => void;
  /** The flooring on screen for an option offered in several: what was picked inside it, else its first. */
  current: (first: number) => number;
};

const Viewed = createContext<Ctx | null>(null);

/** `parts`: each option's Part (`partOf()`), by option index, worked out on the server from the frozen copy. */
export function ViewedOptions({ parts, children }: { parts: string[]; children: ReactNode }) {
  const [viewed, setViewed] = useState<Record<string, number>>({});
  const chosen = useRef<Record<number, number>>({});
  const view = useCallback(
    (index: number) => {
      const part = parts[index];
      if (part === undefined) return;
      setViewed((v) => (v[part] === index ? v : { ...v, [part]: index }));
    },
    [parts],
  );
  const choose = useCallback((first: number, index: number) => {
    chosen.current[first] = index;
  }, []);
  const current = useCallback((first: number) => chosen.current[first] ?? first, []);
  const value = useMemo(() => ({ viewed, view, choose, current }), [viewed, view, choose, current]);
  return <Viewed.Provider value={value}>{children}</Viewed.Provider>;
}

/** For the tabs and the flooring picker: report what is on screen. Null outside the provider. */
export const useViewReport = () => useContext(Viewed);

/**
 * For the Accept panel and PlanAtEnd: `apply(part, index)` runs for each Part whose on-screen option changed since the
 * last time, so a pick made at the bottom is left alone until the customer looks at another option in that Part.
 */
export function useFollowViewed(apply: (part: string, index: number) => void) {
  const ctx = useContext(Viewed);
  const seen = useRef<Record<string, number>>({});
  const run = useRef(apply);
  useEffect(() => {
    run.current = apply;
  });
  const viewed = ctx?.viewed;
  useEffect(() => {
    if (!viewed) return;
    for (const [part, index] of Object.entries(viewed)) {
      if (seen.current[part] === index) continue;
      seen.current[part] = index;
      run.current(part, index);
    }
  }, [viewed]);
}
