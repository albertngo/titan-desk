import { round2 } from "@/lib/calc";
import { money as cad } from "@/lib/format";

/**
 * Quoted against final (Albert, 2026-12-07; vault 05_decisions/2026-12-07-quote-final-numbers-everyone-live and
 * -no-commission): what a won job was quoted at, what change orders moved, and what Notion Project Financials says it
 * made, with the reasons it differs. Every quoter sees it, read live. Profit and margin only: no commission figure is ever
 * read or shown. Only for a finished job whose costs are marked complete (2026-12-07,
 * 05_decisions/2026-12-07-quote-final-numbers-only-when-complete): before that, no figure at all. Pure; read by src/lib/quotes/changesLoad.ts, shown by src/components/FinalNumbers.tsx.
 */

/** The contract as it stands now (changes in): price before and with HST, our cost, and the labour part of that cost. */
export type QuotedNow = { subtotal: number; total: number; cost: number; labourCost: number };

/** One sent change order's price and cost before HST. */
export type ChangeMoney = { price: number; cost: number };

/** Notion Project Financials, the fields the app reads. Null where Notion has no figure. */
export type FinalFigures = {
  /** HST included, as Notion has it. */
  revenue: number | null;
  labour: number | null;
  flooringMaterial: number | null;
  otherCosts: number | null;
  nfmProfit: number | null;
  nfmGuessed: number | null;
  /** Total Project Profit (With NFM Profits). */
  profit: number | null;
  creditLost: number | null;
  unloggedReturns: number | null;
  costsComplete: boolean;
  /** The Project Costs lines the row's profit counts, by page id (2026-12-21); null when the list can't be read whole. */
  counted: string[] | null;
};

/** A cost line from Project Costs, as the Changes log reads it. */
export type CostLine = { cost: number | null; quoted: number | null; why: string | null; made: "outside" | "added" | "other"; name: string; category?: string | null; id?: string | null };

export type Row = { price: number; cost: number; profit: number; margin: number | null };
export type Reason = { label: string; profit: number; detail?: string };
/** Why there are no numbers yet, in plain words; null when they can be shown. */
export function notReadyYet(finished: boolean, final: FinalFigures | null): string | null {
  if (!finished) return "Final numbers show once the job is finished and its costs are marked complete in Notion.";
  if (!final) return "Final numbers show once the job has a Project Financials row in Notion with Costs Complete ticked.";
  if (!final.costsComplete) return "Final numbers show once Costs Complete is ticked on the job's Project Financials row in Notion.";
  if (final.revenue === null || final.profit === null) return "Project Financials has no revenue or profit for this job yet.";
  return null;
}

export type Comparison = {
  quoted: Row;
  changes: Row & { count: number };
  quotedNow: Row;
  /**
   * Notion's profit as Notion works it out, and its margin on the contract's price before HST. No price or cost: Notion's
   * Revenue includes HST, and nothing in Notion says whether a job was HST-free, partial or materials-only (Albert,
   * 2026-12-07), so the app never converts it.
   */
  final: { profit: number; margin: number | null };
  /** Final profit less quoted profit (as first quoted), and margin points. */
  difference: { profit: number; marginPts: number | null };
  /** Why the profit moved, biggest first; they add up to `difference.profit`. */
  reasons: Reason[];
  /** Costs on the project that Notion's profit doesn't count yet (2026-12-21): not linked to its Project Financials row. */
  uncounted: { name: string; amount: number }[];
  notes: string[];
};

const marginOf = (price: number, profit: number) => (price > 0 ? Math.round((profit / price) * 1000) / 10 : null);
const row = (price: number, cost: number): Row => ({ price: round2(price), cost: round2(cost), profit: round2(price - cost), margin: marginOf(price, price - cost) });

/**
 * The project's costs that its Project Financials row isn't counting (2026-12-21). Notion's profit adds up only the lines
 * linked on the row; a new line is linked by a Make run each morning, and never on a row already paid out (vault
 * 05_decisions/2026-12-04-financials-links-daily-sync). Said beside the profit, never taken off it, so the app's figure
 * and Notion's are always the same one.
 */
export function uncountedCosts(counted: string[] | null, costs: CostLine[] | null): CostLine[] {
  if (!counted || !costs) return [];
  const on = new Set(counted);
  return costs.filter((c) => c.id && c.cost && !on.has(c.id));
}

/**
 * Profit against profit. The quoted side is before HST, from the contract. The final side is Notion's own profit; its
 * margin is taken on the contract's price with changes, before HST, which the app knows exactly whatever the job's HST.
 */
export function compareFinal(now: QuotedNow, sentChanges: ChangeMoney[], final: FinalFigures & { revenue: number; profit: number }, all: CostLine[] | null): Comparison {
  // A cost Notion's profit doesn't count can't be why the profit moved.
  const missing = uncountedCosts(final.counted, all);
  const costs = (all ?? []).filter((c) => !missing.includes(c));
  const ch = sentChanges.reduce((a, c) => ({ price: a.price + c.price, cost: a.cost + c.cost }), { price: 0, cost: 0 });
  const quotedNow = row(now.subtotal, now.cost);
  const quoted = row(now.subtotal - ch.price, now.cost - ch.cost);
  const changes = { ...row(ch.price, ch.cost), margin: null, count: sentChanges.length };
  const notes: string[] = [];
  const fin = { profit: round2(final.profit), margin: marginOf(quotedNow.price, final.profit) };
  const diff = round2(fin.profit - quoted.profit);

  const reasons: Reason[] = [];
  if (sentChanges.length) reasons.push({ label: `Change orders (${sentChanges.length})`, profit: round2(ch.price - ch.cost), detail: `price ${signed(ch.price)}, cost ${signed(ch.cost)}` });
  if (final.labour !== null) reasons.push({ label: "Labour paid against labour quoted", profit: round2(now.labourCost - final.labour), detail: `quoted ${money(now.labourCost)}, paid ${money(final.labour)}` });
  const byWhy = new Map<string, number>();
  for (const c of costs) {
    if (c.made === "outside" || !c.cost) continue;
    // A line typed into Notion with no Why? is named only when its kind is Other: labour has its own line above, and a
    // planned bin, delivery or store item is already in the quote's cost.
    if (c.made === "other" && !c.why && c.category !== "Other") continue;
    const why = c.why ?? (c.made === "other" ? "Other, typed into Notion" : "Added, planned");
    byWhy.set(why, (byWhy.get(why) ?? 0) + c.cost);
  }
  for (const [why, sum] of byWhy) reasons.push({ label: `Costs added: ${why}`, profit: round2(-sum) });
  const outside = costs.filter((c) => c.made === "outside" && c.cost !== null && c.quoted !== null);
  const over = outside.reduce((a, c) => a + (c.cost! - c.quoted!), 0);
  if (outside.length && Math.abs(over) >= 0.005) reasons.push({ label: "Outside materials against what was quoted", profit: round2(-over), detail: `${outside.length} ${outside.length === 1 ? "line" : "lines"} with a receipt` });
  if (final.creditLost) reasons.push({ label: "Credit lost on unlogged returns", profit: round2(-final.creditLost) });
  const known = round2(reasons.reduce((a, r) => a + r.profit, 0));
  const rest = round2(diff - known);
  if (Math.abs(rest) >= 0.5) reasons.push({ label: "Everything else (materials, NFM, HST, what was collected)", profit: rest, detail: "what the lines above don't explain" });
  reasons.sort((a, b) => Math.abs(b.profit) - Math.abs(a.profit));

  if (final.nfmGuessed) notes.push(`${final.nfmGuessed} non-flooring ${final.nfmGuessed === 1 ? "line uses" : "lines use"} the 25% guess, not Lightspeed's cost.`);
  if (final.unloggedReturns) notes.push(`Unlogged returns on this job: ${money(final.unloggedReturns)}.`);
  notes.push("Labour quoted is the cost of every line outside Materials, so the labour line is close, not exact. The total difference is exact.");
  return { quoted, changes, quotedNow, final: fin, difference: { profit: diff, marginPts: fin.margin !== null && quoted.margin !== null ? Math.round((fin.margin - quoted.margin) * 10) / 10 : null }, reasons, uncounted: missing.map((c) => ({ name: c.name, amount: round2(c.cost!) })), notes };
}

const money = (n: number) => cad(Math.abs(n));
const signed = (n: number) => `${n < 0 ? "−" : "+"}${money(n)}`;
