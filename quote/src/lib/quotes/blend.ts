import { round, type OptionTotals } from "@/lib/calc";

/**
 * Blended Financials (Albert, 2026-11-29: "id like the financials to calculate on the options that I am selecting";
 * vault `05_decisions/2026-11-29-quote-blended-financials-ticks`). Ticked options are added together; nothing ticked
 * leaves Financials on the open option. A view only: never saved, never sent. Pure.
 */

const round2 = (x: number) => round(x, 2);

/** The ticked options' totals added up; margin worked out again from the sums, as `optionTotals()` does for one. */
export function blendTotals(list: OptionTotals[]): OptionTotals {
  const sum = (k: keyof Omit<OptionTotals, "marginPct">) => round2(list.reduce((a, t) => a + t[k], 0));
  const subtotal = sum("subtotal");
  const cost = sum("cost");
  return {
    preDiscount: sum("preDiscount"),
    discount: sum("discount"),
    subtotal,
    cost,
    profit: sum("profit"),
    marginPct: subtotal > 0 ? round(((subtotal - cost) / subtotal) * 100, 1) : null,
    hst: sum("hst"),
    total: sum("total"),
    payment1: sum("payment1"),
    payment2: sum("payment2"),
    paymentFinal: sum("paymentFinal"),
  };
}

/** The blend's discount as a share of its price before discounts (each option keeps its own discounts). */
export function blendDiscountRate(t: OptionTotals): number {
  return t.preDiscount > 0 ? Math.abs(t.discount) / t.preDiscount : 0;
}

/** What each option brings to the choice: whether it can be ticked at all, and whether it is ticked for you. */
export type BlendOption = { id: string; notOffered?: boolean; accepted?: boolean };

/**
 * The options in the blend: the accepted ones always ("an accepted project means selecting those automatically"),
 * plus those ticked on this device that still exist and are offered ("not offered cannot be selected"), in tab order.
 */
export function blendedIds(options: BlendOption[], ticked: readonly string[]): string[] {
  const on = new Set(ticked);
  return options.filter((o) => !o.notOffered && (o.accepted || on.has(o.id))).map((o) => o.id);
}

/** Whether an option's tick can be changed: not a Not offered option, and not an accepted one (always ticked). */
export function canTick(o: BlendOption): boolean {
  return !o.notOffered && !o.accepted;
}

/** The heading over blended Financials. */
export function blendTitle(n: number): string {
  return `Blended: ${n} option${n === 1 ? "" : "s"}`;
}
