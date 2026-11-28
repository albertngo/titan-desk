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
  /**
   * The option on screen, per Part, and how many times it was put there: `n` moves on every report, so opening the tab
   * that is already open picks it again at the bottom after "No … for now" (2026-11-28).
   */
  viewed: Record<string, { index: number; n: number }>;
  /** An option was put on screen. */
  view: (index: number) => void;
  /** The flooring picked inside an option offered in several (keyed by its first member), so its tab shows that one. */
  choose: (first: number, index: number) => void;
  /** The flooring on screen for an option offered in several: what was picked inside it, else its first. */
  current: (first: number) => number;
  /**
   * The other way (Albert, 2026-11-28: "the reverse should also occur"): an option picked at the bottom asks the tabs and
   * the flooring picker to show it. `anchor` is the box it was picked in, kept where it is on screen while the options
   * above change height (`settle()`).
   */
  show: (index: number, anchor?: Element | null) => void;
  /** For the tabs and the flooring picker: run `fn` on every `show()`, from the click itself. Returns the unsubscribe. */
  onShow: (fn: (index: number) => void) => () => void;
  /** Called by whoever changed what is shown for a `show()`, once laid out: puts the anchor back where it was. */
  settle: () => void;
};

const Viewed = createContext<Ctx | null>(null);

/** `parts`: each option's Part (`partOf()`), by option index, worked out on the server from the frozen copy. */
export function ViewedOptions({ parts, children }: { parts: string[]; children: ReactNode }) {
  const [viewed, setViewed] = useState<Record<string, { index: number; n: number }>>({});
  const listeners = useRef(new Set<(index: number) => void>());
  const chosen = useRef<Record<number, number>>({});
  const anchor = useRef<{ el: Element; top: number } | null>(null);
  const view = useCallback(
    (index: number) => {
      const part = parts[index];
      if (part === undefined) return;
      setViewed((v) => ({ ...v, [part]: { index, n: (v[part]?.n ?? 0) + 1 } }));
    },
    [parts],
  );
  const choose = useCallback((first: number, index: number) => {
    chosen.current[first] = index;
  }, []);
  const current = useCallback((first: number) => chosen.current[first] ?? first, []);
  const show = useCallback((index: number, el?: Element | null) => {
    anchor.current = el ? { el, top: el.getBoundingClientRect().top } : null;
    for (const fn of listeners.current) fn(index);
  }, []);
  const onShow = useCallback((fn: (index: number) => void) => {
    listeners.current.add(fn);
    return () => void listeners.current.delete(fn);
  }, []);
  const settle = useCallback(() => {
    const a = anchor.current;
    if (!a) return;
    const drift = a.el.getBoundingClientRect().top - a.top;
    if (Math.abs(drift) > 1) window.scrollBy({ top: drift, behavior: "instant" as ScrollBehavior });
  }, []);
  const value = useMemo(() => ({ viewed, view, choose, current, show, onShow, settle }), [viewed, view, choose, current, show, onShow, settle]);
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
  // The last report seen per Part, by its count: a new report of the same option counts too.
  const seen = useRef<Record<string, number>>({});
  const run = useRef(apply);
  useEffect(() => {
    run.current = apply;
  });
  const viewed = ctx?.viewed;
  useEffect(() => {
    if (!viewed) return;
    for (const [part, { index, n }] of Object.entries(viewed)) {
      if (seen.current[part] === n) continue;
      seen.current[part] = n;
      run.current(part, index);
    }
  }, [viewed]);
}
