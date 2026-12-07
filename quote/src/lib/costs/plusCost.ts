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

/**
 * Fix and Remove (Albert, 2026-12-07; vault 05_decisions/2026-12-07-quote-cost-fix-and-remove): a cost added in the app
 * can be fixed or removed from +C/O's Cost tab by whoever added it, or by an admin. The Notion line is changed in place
 * with a dated note of what it was, what it is, who and why. Remove sets the amount to $0 and keeps the line: nothing is
 * ever deleted.
 */
export const REMOVED_PREFIX = "Removed: ";

/** A line's name says it was removed. */
export const isRemoved = (name: string) => name.startsWith(REMOVED_PREFIX);

/** May this person fix or remove a cost? Whoever added it (by name or email, any case), or an admin. */
export function mayChangeCost(person: { name: string | null; email: string }, addedBy: string | null, admins: string[]): boolean {
  const low = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();
  if (admins.map(low).includes(low(person.email))) return true;
  const by = low(addedBy);
  return by !== "" && (by === low(person.email) || by === low(person.name));
}

export type CostNow = { amount: number | null; category: string | null; why: string | null; note: string };
export type CostFix = { amount: number; category: string; why: string | null; note: string; reason: string };

/** Why a fix can't go to Notion, in plain words; null when it can. The same limits as adding, plus a reason and a change. */
export function costFixProblem(fix: Partial<CostFix> | null | undefined, now: CostNow): string | null {
  if (!fix || typeof fix !== "object") return "Nothing to fix.";
  const bad = plusCostProblem({ amount: fix.amount, category: fix.category, why: fix.why ?? null, note: fix.note });
  if (bad) return bad;
  if (typeof fix.reason !== "string" || !fix.reason.trim()) return "Say why it's being fixed, in a few words.";
  if (costChanges(now, fix as CostFix).length === 0) return "Nothing changed.";
  return null;
}

/** Why a removal can't go ahead; null when it can. */
export function costRemoveProblem(reason: string | null | undefined, now: CostNow & { name: string }): string | null {
  if (isRemoved(now.name)) return "It's already removed.";
  if (typeof reason !== "string" || !reason.trim()) return "Say why it's being removed, in a few words.";
  return null;
}

const dollars = (n: number | null) => (n === null ? "no amount" : `$${n.toFixed(2)}`);

/** What a fix changes, one phrase each ("amount $120.00 to $95.00"). Empty when nothing does. */
export function costChanges(now: CostNow, fix: Pick<CostFix, "amount" | "category" | "why" | "note">): string[] {
  const out: string[] = [];
  const amount = Math.round(fix.amount * 100) / 100;
  if (now.amount === null || Math.abs(now.amount - amount) >= 0.005) out.push(`amount ${dollars(now.amount)} to ${dollars(amount)}`);
  if ((now.category ?? "") !== fix.category) out.push(`kind ${now.category ?? "none"} to ${fix.category}`);
  if ((now.why ?? "") !== (fix.why ?? "")) out.push(`why ${now.why ?? "Planned cost"} to ${fix.why ?? "Planned cost"}`);
  const was = now.note.replace(/\s+/g, " ").trim();
  const is = fix.note.replace(/\s+/g, " ").trim();
  if (was !== is) out.push(`what it was "${was}" to "${is}"`);
  return out;
}
