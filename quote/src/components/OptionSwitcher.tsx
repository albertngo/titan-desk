"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useViewReport } from "@/components/ViewedOptions";

/**
 * The options on a customer's quote, side by side (Albert, 2026-10-31: "it should stay in the same
 * section and just show the different details instead of scrolling down"). A row of compact option
 * buttons, and right under it the chosen option's full details; picking another swaps the details in
 * place, so nobody jumps down the page and back. It starts on the recommended option, else the first.
 *
 * The panels are drawn on the server (CustomerQuote) and only shown or hidden here, so this file holds
 * no figure of its own. Every panel stays in the page: printing shows them all, one after another.
 */

export type SwitchTab = {
  /** 1-based option number, as everywhere else the customer sees it. */
  no: number;
  name: string;
  price: string;
  tag: string;
  recommended: boolean;
  /** Compare first (2026-12-16, layout C): the total with HST, when the quote adds it, and the option's own words. */
  withHst?: string | null;
  blurb?: string | null;
  /**
   * An option offered in several floorings (Albert, 2026-12-16: "the From value has to follow"): each flooring's own price,
   * by option index, so the tab shows the one picked in "Choose your flooring" instead of "from".
   */
  choices?: { index: number; price: string; withHst: string | null }[];
};

export function OptionSwitcher({
  label,
  heading,
  tabs,
  panels,
  views,
}: {
  label: string;
  heading: string;
  tabs: SwitchTab[];
  panels: React.ReactNode[];
  /**
   * The option indexes behind each tab (several for an option offered in several floorings), so the schedule at the end
   * follows the tab on screen (Albert, 2026-11-28; `ViewedOptions`).
   */
  views?: number[][];
}) {
  const first = Math.max(0, tabs.findIndex((t) => t.recommended));
  const [on, setOn] = useState(first);
  const report = useViewReport();
  /** An option picked at the bottom (2026-11-28) that this row is switching to, so the page is held by that box instead. */
  const asked = useRef<number | null>(null);
  // The tab on screen, from the start and on every switch, is what the bottom of the page follows.
  useEffect(() => {
    const members = views?.[on];
    if (!report || !members?.length) return;
    report.view(asked.current !== null && members.includes(asked.current) ? asked.current : report.current(members[0]));
    asked.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  const id = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const [from, setFrom] = useState<"left" | "right" | null>(null);
  // The other way (Albert, 2026-11-28): an option picked at the bottom opens its tab here, without moving the page.
  const onNow = useRef(on);
  useEffect(() => {
    onNow.current = on;
  }, [on]);
  useEffect(() => {
    if (!report || !views) return;
    return report.onShow((index) => {
      const k = views.findIndex((m) => m.includes(index));
      if (k < 0 || k === onNow.current) return;
      asked.current = index;
      setFrom(k > onNow.current ? "right" : "left");
      setOn(k);
    });
  }, [report, views]);
  const row = useRef<HTMLDivElement>(null);
  /** Where the option buttons sat on screen when one was pressed, so the page can be put back exactly there. */
  const held = useRef<number | null>(null);

  const pick = (k: number, focus = false) => {
    // The open tab tapped again still counts as looking at it (2026-11-28): after "No … for now" at the bottom, it picks it again.
    if (k === on) {
      const members = views?.[k];
      if (report && members?.length) report.view(report.current(members[0]));
      return;
    }
    held.current = row.current?.getBoundingClientRect().top ?? null;
    setFrom(k > on ? "right" : "left");
    setOn(k);
    if (focus) buttons.current[k]?.focus({ preventScroll: true });
  };

  // Switching never moves the page (Albert, 2026-10-31: "it doesn't scroll down into an odd place"): options of
  // different lengths would otherwise shift what is on screen, so the buttons are kept where the finger left them.
  useLayoutEffect(() => {
    // Switched from the bottom: the box it was picked in stays put, not this row.
    if (held.current === null && asked.current !== null) report?.settle();
    if (held.current === null || !row.current) return;
    const drift = row.current.getBoundingClientRect().top - held.current;
    held.current = null;
    if (Math.abs(drift) > 1) window.scrollBy({ top: drift, behavior: "instant" as ScrollBehavior });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  // Arrow keys move between options, as on any tab row.
  const onKey = (e: React.KeyboardEvent, k: number) => {
    const n = tabs.length;
    const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (k + 1) % n : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (k - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (to === null) return;
    e.preventDefault();
    pick(to, true);
  };

  const several = tabs.length > 1;
  /** The flooring on screen for a tab with several (its price follows the pick), else the tab as sent. */
  const shown = (t: SwitchTab) => {
    const c = t.choices;
    if (!c?.length || !report) return { price: t.price, withHst: t.withHst ?? null };
    // The flooring on screen in this option, or the one last picked in it, so looking at another option keeps it.
    const now = c.find((x) => Object.values(report.viewed).some((v) => v.index === x.index));
    const kept = report.current(c[0].index);
    const pick = now ?? (kept !== c[0].index ? c.find((x) => x.index === kept) : undefined);
    return pick ? { price: pick.price, withHst: pick.withHst } : { price: t.price, withHst: t.withHst ?? null };
  };
  const anyHst = tabs.some((t) => t.withHst || t.choices?.some((c) => c.withHst));
  const anyBlurb = tabs.some((t) => t.blurb);
  const rows = 3 + (anyHst ? 1 : 0) + (anyBlurb ? 1 : 0);

  return (
    // One framed section per group (Albert, 2026-10-31: "more like a header and more obvious… more of a border, so
    // that you can visually see what the options are"): a header band, the option buttons, and the details, all
    // inside the same border, so it is plain which options and which details belong together.
    <section className={`cq-switch${several ? "" : " single"}`} aria-labelledby={`${id}-h`}>
      <header className="cq-switch-h">
        <h2 id={`${id}-h`}>{heading}</h2>
        <p className="cq-switch-hint">{tabs.length > 1 ? `${tabs.length} to compare. Tap one to see everything it includes.` : "What it includes is below."}</p>
      </header>
      {/* Compare first (Albert, 2026-12-16, "try C"): the options as columns of one table on a PC, under row names, and
          stacked cards on a phone. Each column is still the tab that shows that option's details below. A row nobody
          fills is left out, and a lone option gets no table at all (Albert, same day: "when its just one option"). */}
      {several && (
        <div ref={row} className="cq-tabs cq-cmp" role="tablist" aria-label={label} style={{ "--n": tabs.length, "--rows": rows } as React.CSSProperties}>
          <div className="cq-cmp-k" aria-hidden>
            <span />
            <span>Price</span>
            {anyHst && <span>With HST</span>}
            {anyBlurb && <span>What it is</span>}
            <span />
          </div>
          {tabs.map((t, k) => (
            <button
              key={t.no}
              ref={(el) => {
                buttons.current[k] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-t${k}`}
              aria-selected={k === on}
              aria-controls={`${id}-p${k}`}
              tabIndex={k === on ? 0 : -1}
              className={`cq-tab${k === on ? " on" : ""}`}
              onClick={() => pick(k)}
              onKeyDown={(e) => onKey(e, k)}
            >
              <span className="hd">
                <span className="top">
                  <span className="no">Option {t.no}</span>
                  {t.recommended && <span className="rec">Recommended</span>}
                </span>
                <span className="nm">{t.name}</span>
              </span>
              <span className="prr">
                <span className="pr">{shown(t).price}</span> <span className="tg">{t.tag}</span>
              </span>
              {anyHst && <span className="wh">{shown(t).withHst ?? ""}</span>}
              {anyBlurb && <span className="ds">{t.blurb ?? ""}</span>}
              <span className="go">{k === on ? "Showing below" : "See what it includes"}</span>
            </button>
          ))}
        </div>
      )}
      {panels.map((p, k) => (
        <div key={k} role="tabpanel" id={`${id}-p${k}`} aria-labelledby={`${id}-t${k}`} className={`cq-panel${k === on ? " on" : ""}`} data-from={k === on && from ? from : undefined}>
          {p}
        </div>
      ))}
    </section>
  );
}
