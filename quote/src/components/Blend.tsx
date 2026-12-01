"use client";

import { useState, type ReactNode } from "react";
import { totalsWithBundle, type LineInput, type OptionTotals } from "@/lib/calc";
import { bundleTaken, BUNDLE_LABEL, type BundleDiscount } from "@/lib/pricing/bundle";
import { money, pct } from "@/lib/format";
import { blendDiscountRate, blendedIds, blendTitle, blendTotals, canTick, heldBy, rivalsOf, type BlendOption } from "@/lib/quotes/blend";
import { useBlendTicks } from "@/lib/quotes/blendTicks";
import { Financials } from "./Financials";

/**
 * Blended Financials (Albert, 2026-11-29: "a 'checkmark' on each option tab; to 'include' in financials"; vault
 * `05_decisions/2026-11-29-quote-blended-financials-ticks`). The tick on a tab or in the phone's option list, and the
 * Financials and money strip that add the ticked options up. Nothing ticked: the open option's own figures, as before.
 */

/**
 * The tick. It sits inside a tab (a link or a button), so it stops the press from also opening the option. `among` is
 * every option, so a tick switches within its space (2026-11-29): ticking one alternative takes the tick off the others.
 */
export function BlendTick({ blendKey, option, label, among = [] }: { blendKey: string; option: BlendOption; label: string; among?: BlendOption[] }) {
  const [ticked, tick] = useBlendTicks(blendKey);
  const all = among.some((o) => o.id === option.id) ? among : [...among, option];
  const on = Boolean(option.accepted) || blendedIds(all, ticked).includes(option.id);
  const holder = heldBy(all, option);
  const free = canTick(option) && !holder;
  const title = option.notOffered
    ? "Not offered: can't be added to Financials"
    : option.accepted
      ? "Accepted: always in Financials"
      : holder
        ? `${option.space ?? "This space"} has an accepted option, so this one can't be added`
        : on
          ? `Take ${label} out of Financials`
          : `Add ${label} to Financials${rivalsOf(all, option).length ? ` (instead of the other ${option.space ?? "option"} options)` : ""}`;
  const flip = () => free && tick(option.id, !on, rivalsOf(all, option));
  return (
    <span
      role="checkbox"
      aria-checked={on}
      aria-disabled={!free}
      aria-label={title}
      title={title}
      tabIndex={free ? 0 : -1}
      className={["btick", on ? "on" : "", free ? "" : "fixed"].filter(Boolean).join(" ")}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        flip();
      }}
      onKeyDown={(e) => {
        if (e.key !== " " && e.key !== "Enter") return;
        e.preventDefault();
        e.stopPropagation();
        flip();
      }}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 12 5 5 9-10" />
      </svg>
    </span>
  );
}

/** One option's figures, enough to add it into a blend. */
export type BlendFigures = BlendOption & { name: string; totals: OptionTotals; lines: LineInput[]; hstAll?: boolean; /** Floorings on several installs (2026-12-01), one per install. */ detail?: string[] };

/**
 * The ticked options' sum, or null when nothing is ticked. Ticked across two or more spaces, the bundle discount that
 * fits them comes off (2026-11-30), so Financials shows what the customer would pay for them together.
 */
export function useBlend(blendKey: string, options: BlendFigures[], bundle: BundleDiscount | null = null) {
  const [ticked] = useBlendTicks(blendKey);
  const ids = blendedIds(options, ticked);
  if (ids.length === 0) return null;
  const picked = options.filter((o) => ids.includes(o.id));
  const taken = bundleTaken(bundle, picked.map((o) => ({ part: o.space ?? o.id, ref: o.id, subtotal: o.totals.subtotal, hst: o.totals.hst, hstAll: o.hstAll ?? true })));
  const t = totalsWithBundle(blendTotals(picked.map((o) => o.totals)), taken?.money ?? null);
  return { t, picked, bundle: taken?.money.amount ?? 0, lines: picked.flatMap((o) => o.lines), title: blendTitle(picked.length) };
}

/** Each ticked option's total, and the bundle discount as its own row when one comes off. */
const blendParts = (b: NonNullable<ReturnType<typeof useBlend>>) => [
  ...b.picked.map((o) => ({ name: o.name, total: o.totals.total, margin: o.totals.marginPct, ...(o.detail ? { detail: o.detail } : {}) })),
  ...(b.bundle > 0 ? [{ name: BUNDLE_LABEL, total: -b.bundle, margin: null }] : []),
];

/** Financials for the ticked options; the open option's own (children) when nothing is ticked. */
export function BlendFinancials({ blendKey, options, customer, bundle = null, children }: { blendKey: string; options: BlendFigures[]; customer: boolean; bundle?: BundleDiscount | null; children: ReactNode }) {
  const b = useBlend(blendKey, options, bundle);
  if (!b) return <>{children}</>;
  return <Financials title={b.title} parts={blendParts(b)} t={b.t} lines={b.lines} discountRate={blendDiscountRate(b.t)} showHst agrees={null} customer={customer} hideSchedule />;
}

/**
 * The phone's money sheet (Albert, 2026-11-29: "a 'combined' financials section or tab to personally select which combo i
 * want to see"; vault `05_decisions/2026-11-29-quote-phone-combined-financials`): the strip always shows the option on
 * screen; its sheet has "This option" (children) and "Combined", every option with a checkbox and the blend on top.
 */
export function BlendSheet({ blendKey, options, customer, bundle = null, children }: { blendKey: string; options: BlendFigures[]; customer: boolean; bundle?: BundleDiscount | null; children: ReactNode }) {
  const [tab, setTab] = useState<"one" | "combined">("one");
  const [ticked, tick] = useBlendTicks(blendKey);
  const b = useBlend(blendKey, options, bundle);
  return (
    <>
      <div className="bsheet-seg" role="tablist" aria-label="Which figures">
        <button type="button" role="tab" aria-selected={tab === "one"} onClick={() => setTab("one")}>
          This option
        </button>
        <button type="button" role="tab" aria-selected={tab === "combined"} onClick={() => setTab("combined")}>
          Combined{b ? ` (${b.picked.length})` : ""}
        </button>
      </div>
      {tab === "one" ? (
        children
      ) : (
        <div className="bsheet-c">
          {/* The blend's three figures stay at the top while options are ticked; the full Financials are under the list. */}
          {b ? (
            <div className="bsheet-sum" role="status">
              <span className="bsheet-sum-t">
                <span>{b.title}</span>
                <b>{money(b.t.total)}</b>
              </span>
              {!customer && b.t.marginPct !== null && (
                <span className="bsheet-sum-m">
                  <b>{pct(b.t.marginPct, 1)}</b>
                  <span>margin</span>
                </span>
              )}
              {!customer && (
                <span className="bsheet-sum-m">
                  <b>{money(b.t.profit)}</b>
                  <span>profit</span>
                </span>
              )}
            </div>
          ) : (
            <p className="bsheet-empty">Tick the options to add up.</p>
          )}
          <ul className="bsheet-l">
            {options.map((o) => {
              // One per space (2026-11-29): a tick switches between the alternatives for the same room or stairs.
              const on = Boolean(o.accepted) || blendedIds(options, ticked).includes(o.id);
              const free = canTick(o) && !heldBy(options, o);
              const notes = [o.accepted ? "Accepted" : null, o.notOffered ? "Not offered" : null].filter(Boolean).join(" · ");
              return (
                <li key={o.id}>
                  <button type="button" role="checkbox" aria-checked={on} disabled={!free} className="bsheet-r" onClick={() => tick(o.id, !on, rivalsOf(options, o))}>
                    <span className={["btick", on ? "on" : "", free ? "" : "fixed"].filter(Boolean).join(" ")} aria-hidden>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m5 12 5 5 9-10" />
                      </svg>
                    </span>
                    <span className="bsheet-n">
                      <b>{o.name || "Untitled"}</b>
                      {notes && <span>{notes}</span>}
                    </span>
                    <span className="bsheet-v">
                      <b>{money(o.totals.total)}</b>
                      {!customer && o.totals.marginPct !== null && <span>{pct(o.totals.marginPct, 1)} margin</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {b && <Financials title={b.title} parts={blendParts(b)} t={b.t} lines={b.lines} discountRate={blendDiscountRate(b.t)} showHst agrees={null} customer={customer} hideSchedule />}
        </div>
      )}
    </>
  );
}
