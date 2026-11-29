"use client";

import type { ReactNode } from "react";
import type { LineInput, OptionTotals } from "@/lib/calc";
import { money, pct } from "@/lib/format";
import { blendDiscountRate, blendedIds, blendTitle, blendTotals, canTick, type BlendOption } from "@/lib/quotes/blend";
import { useBlendTicks } from "@/lib/quotes/blendTicks";
import { Financials } from "./Financials";
import { MoneyStrip } from "./MoneyStrip";

/**
 * Blended Financials (Albert, 2026-11-29: "a 'checkmark' on each option tab; to 'include' in financials"; vault
 * `05_decisions/2026-11-29-quote-blended-financials-ticks`). The tick on a tab or in the phone's option list, and the
 * Financials and money strip that add the ticked options up. Nothing ticked: the open option's own figures, as before.
 */

/** The tick. It sits inside a tab (a link or a button), so it stops the press from also opening the option. */
export function BlendTick({ blendKey, option, label }: { blendKey: string; option: BlendOption; label: string }) {
  const [ticked, tick] = useBlendTicks(blendKey);
  const on = Boolean(option.accepted) || (!option.notOffered && ticked.includes(option.id));
  const free = canTick(option);
  const title = option.notOffered ? "Not offered: can't be added to Financials" : option.accepted ? "Accepted: always in Financials" : on ? `Take ${label} out of Financials` : `Add ${label} to Financials`;
  const flip = () => free && tick(option.id, !on);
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
export type BlendFigures = BlendOption & { name: string; totals: OptionTotals; lines: LineInput[] };

/** The ticked options' sum, or null when nothing is ticked. */
export function useBlend(blendKey: string, options: BlendFigures[]) {
  const [ticked] = useBlendTicks(blendKey);
  const ids = blendedIds(options, ticked);
  if (ids.length === 0) return null;
  const picked = options.filter((o) => ids.includes(o.id));
  const t = blendTotals(picked.map((o) => o.totals));
  return { t, picked, lines: picked.flatMap((o) => o.lines), title: blendTitle(picked.length) };
}

/** Financials for the ticked options; the open option's own (children) when nothing is ticked. */
export function BlendFinancials({ blendKey, options, customer, children }: { blendKey: string; options: BlendFigures[]; customer: boolean; children: ReactNode }) {
  const b = useBlend(blendKey, options);
  if (!b) return <>{children}</>;
  return <Financials title={b.title} names={b.picked.map((o) => o.name)} t={b.t} lines={b.lines} discountRate={blendDiscountRate(b.t)} showHst agrees={null} customer={customer} hideSchedule />;
}

/** The phone's money strip for the ticked options; the open option's own (`single`) when nothing is ticked. */
export function BlendMoneyStrip({
  blendKey,
  options,
  customer,
  single,
  children,
}: {
  blendKey: string;
  options: BlendFigures[];
  customer: boolean;
  single: { name: string; total: string; margin: string | null; profit: string | null };
  children: ReactNode;
}) {
  const b = useBlend(blendKey, options);
  if (!b) return <MoneyStrip {...single}>{children}</MoneyStrip>;
  return (
    <MoneyStrip name={b.title} total={money(b.t.total)} margin={customer || b.t.marginPct === null ? null : pct(b.t.marginPct, 1)} profit={customer ? null : money(b.t.profit)}>
      <Financials title={b.title} names={b.picked.map((o) => o.name)} t={b.t} lines={b.lines} discountRate={blendDiscountRate(b.t)} showHst agrees={null} customer={customer} hideSchedule />
    </MoneyStrip>
  );
}
