/**
 * +Cost (Albert, 2026-12-02; vault 05_decisions/2026-12-02-quote-plus-cost-settings-list): a cost added by hand to a won
 * project's Notion Project Costs, for spending the quote and Lightspeed never see. Pure: the words it offers and what makes
 * one unusable. Written by `addProjectCost()` in src/lib/notion/projectCosts.ts; who may use it is Settings' "+Cost" list.
 */

/** Notion Project Costs → Category, as +Cost offers it. Labor is left out: labour goes through payout cards. */
export const COST_CATEGORIES = ["Materials (External)", "Materials (Non-Flooring)", "Disposal", "Delivery", "Other"] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

/** Notion Project Costs → Why? (spelled as Notion has it). Blank = a planned cost. */
export const COST_WHYS = ["Extra Given", "Re-order (our error)", "Work Order", "Goodwill"] as const;
export type CostWhy = (typeof COST_WHYS)[number];

/** Who added a cost (2026-12-06), from the Notes `addProjectCost()` writes ("…in the quote app by Name. …"); null if none. */
export const addedBy = (notes: string): string | null => /in the quote app by (.+?)\.(?:\s|$)/.exec(notes)?.[1]?.trim() || null;

/** The mark a +Cost line carries in Notes. */
export const COST_MARK = "quote-cost:";

export type PlusCost = { amount: number; category: string; why: string | null; note: string };

/** Why a +Cost can't go to Notion, in plain words; null when it can. */
export function plusCostProblem(c: Partial<PlusCost> | null | undefined): string | null {
  if (!c || typeof c !== "object") return "Nothing to add.";
  if (typeof c.amount !== "number" || !Number.isFinite(c.amount) || c.amount <= 0) return "Type an amount above zero.";
  if (c.amount > 50_000) return "That's over $50,000. Add it in Notion if it's right.";
  if (!COST_CATEGORIES.includes(c.category as CostCategory)) return "Pick what kind of cost it is.";
  if (c.why != null && c.why !== "" && !COST_WHYS.includes(c.why as CostWhy)) return "Pick why, or leave it blank for a planned cost.";
  if (typeof c.note !== "string" || !c.note.trim()) return "Say what it was for, in a few words.";
  return null;
}
