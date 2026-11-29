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

/**
 * What each option brings to the choice: whether it can be ticked at all, whether it is ticked for you, and its space.
 * `space` is the option's Part, or its scope when it has none (`partKey()`): options in one space are alternatives for
 * the same room or stairs (Albert, 2026-11-29: "When a floor or stairs quote is in the same 'room' or space; the
 * financials will switch between them and not select both"), so the blend holds one of them at a time.
 */
export type BlendOption = { id: string; notOffered?: boolean; accepted?: boolean; space?: string | null };

/**
 * The options in the blend, in tab order: the accepted ones always ("an accepted project means selecting those
 * automatically"), plus those ticked on this device that still exist and are offered ("not offered cannot be selected"),
 * one per space: an accepted option holds its space, otherwise the latest tick does.
 */
export function blendedIds(options: BlendOption[], ticked: readonly string[]): string[] {
  const live = options.filter((o) => !o.notOffered);
  const held = new Set(live.filter((o) => o.accepted && o.space).map((o) => o.space as string));
  const on = new Set<string>();
  for (const id of [...ticked].reverse()) {
    const o = live.find((x) => x.id === id);
    if (!o || o.accepted) continue;
    if (o.space) {
      if (held.has(o.space)) continue;
      held.add(o.space);
    }
    on.add(o.id);
  }
  return live.filter((o) => o.accepted || on.has(o.id)).map((o) => o.id);
}

/** Whether an option's tick can be changed: not a Not offered option, and not an accepted one (always ticked). */
export function canTick(o: BlendOption): boolean {
  return !o.notOffered && !o.accepted;
}

/** The accepted option holding this option's space, if another one does: then this one can't be ticked. */
export function heldBy<O extends BlendOption>(options: O[], o: BlendOption): O | null {
  if (!o.space || o.accepted) return null;
  return options.find((x) => x.id !== o.id && x.accepted && !x.notOffered && x.space === o.space) ?? null;
}

/** The other options in this option's space: ticking it takes their ticks off. */
export function rivalsOf(options: BlendOption[], o: BlendOption): string[] {
  return o.space ? options.filter((x) => x.id !== o.id && x.space === o.space).map((x) => x.id) : [];
}

/** The ticks after one is flipped: on takes the tick off its rivals in the same space first. */
export function flipTick(ticked: readonly string[], id: string, on: boolean, rivals: readonly string[] = []): string[] {
  const rest = ticked.filter((x) => x !== id && !(on && rivals.includes(x)));
  return on ? [...rest, id] : rest;
}

/** The heading over blended Financials. */
export function blendTitle(n: number): string {
  return `Blended: ${n} option${n === 1 ? "" : "s"}`;
}
