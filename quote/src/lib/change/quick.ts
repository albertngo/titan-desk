/**
 * +C/O, the quick change order (Albert, 2026-11-27; vault 05_decisions/2026-11-27-quote-change-order-label). Pure: the
 * lines the card sends and what makes one unusable. Carried out in src/lib/quotes/quickChange.ts. Tested in
 * tests/quickChange.test.ts. The money (each line's amount before HST) is `coLineAmount()` in calc.ts.
 *
 * Three kinds since 2026-12-02 (vault 05_decisions/2026-12-02-quote-change-order-kinds, -quote-credit-lowers-contract-line):
 * - Work: added (or reduced) work, picked from the Rate Card or Stair Items (which carry their cost) or typed, when a
 *   typed line must say what it costs us ("Our cost"), so the margin is true.
 * - Credit: money back for something specific, with a reason. Usually it lowers a line on the contract (flooring by the
 *   box, work not done by its quantity), so price and cost come down together; a typed credit is for anything not on the
 *   contract, with an optional cost.
 * - Discount: money off with no cost, with a reason in our words; the customer sees "Discount · reason".
 */

/** The sections a typed or picked C/O line can go in, as the card offers them (the mockup's list). */
export const CO_SECTIONS = ["Install", "Moulding", "Materials", "Stairs", "Other"] as const;

export const CO_KINDS = ["work", "credit", "discount"] as const;
export type CoKind = (typeof CO_KINDS)[number];

/** A credit that lowers a line on the contract: which line, and how much comes off (boxes, or the line's own unit). */
export type CoTarget = { key: string; boxes: number | null; qty: number | null };

/** One line of a C/O. */
export type CoLine = {
  kind: CoKind;
  section: string;
  /** Work: a Rate Card row or Stair Item picked from the card (its key); null = typed. */
  entryKey: string | null;
  /** Work and typed credit: what it is. A contract credit: the line's words (shown on the card). */
  description: string;
  /**
   * Work and typed credit: how many. A contract credit: what comes off with waste, as the line is billed (shown on the card).
   * A discount: 1.
   */
  qty: number;
  uom: string | null;
  /** Price per unit as a positive number; a credit or discount is made negative when it is added. */
  rate: number;
  /** What it costs us per unit: required on typed work, optional on a typed credit, unused otherwise. */
  ourCost: number | null;
  /** Why: required on a credit and a discount. */
  reason: string;
  /** A credit that lowers a contract line; null otherwise. */
  target: CoTarget | null;
};

const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const name = (l: Partial<CoLine>) => (typeof l.description === "string" && l.description.trim() ? `"${l.description.trim()}"` : "The line");

/** Why a line can't go on the change, in plain words; null when it can. */
export function coLineProblem(l: Partial<CoLine> | null | undefined): string | null {
  if (!l || typeof l !== "object") return "A line is missing.";
  if (!CO_KINDS.includes(l.kind as CoKind)) return "Pick Work, Credit or Discount.";
  if (l.kind !== "work" && (typeof l.reason !== "string" || !l.reason.trim())) return `${l.kind === "credit" ? "A credit" : "A discount"} needs a reason.`;
  if (l.kind === "discount") {
    if (!ok(l.rate) || l.rate <= 0) return "Type how much comes off.";
    if (l.rate > 100_000) return "That discount is over $100,000. Use the full editor.";
    return null;
  }
  if (l.kind === "credit" && l.target) {
    const t = l.target;
    if (typeof t.key !== "string" || !t.key) return "Pick the line the credit lowers.";
    const boxes = ok(t.boxes) && t.boxes > 0;
    const qty = ok(t.qty) && t.qty > 0;
    if (boxes === qty) return `${name(l)} needs how much comes off: boxes, or the amount in its own unit.`;
    if (boxes && !Number.isInteger(t.boxes)) return "Boxes come back whole.";
    return null;
  }
  if (!CO_SECTIONS.includes(l.section as (typeof CO_SECTIONS)[number])) return "Pick a section for each line.";
  if (typeof l.description !== "string" || !l.description.trim()) return "Each line needs what it is.";
  if (!ok(l.qty) || l.qty <= 0) return `${name(l)} needs a quantity above zero.`;
  if (!ok(l.rate) || l.rate <= 0) return `${name(l)} needs a rate above zero (a credit is made negative for you).`;
  if (l.qty * l.rate > 100_000) return `${name(l)} is over $100,000. Use the full editor for a change that size.`;
  if (l.kind === "work" && !l.entryKey && (!ok(l.ourCost) || l.ourCost < 0)) return `${name(l)} needs what it costs us (0 if nothing).`;
  if (l.ourCost != null && (!ok(l.ourCost) || l.ourCost < 0)) return `${name(l)}: our cost can't be below zero.`;
  return null;
}

/** "Discount · reason", the way the customer reads an accepted-price discount too. */
export const discountWords = (reason: string) => `Discount · ${reason.replace(/\s+/g, " ").trim()}`.slice(0, 200);

/** A contract line the credit form can lower: its key, words, unit, quantity, price and box size. */
export type CreditLine = {
  key: string;
  option: string;
  section: string;
  description: string;
  uom: string | null;
  /** The line's quantity before waste. */
  qty: number;
  waste: number;
  /** Price per unit (the override, else the card's). */
  price: number;
  /** Square feet per box when it is a boxed material; null otherwise. */
  boxSf: number | null;
  /** The catalogue SKU, shown and searched in the credit picker (2026-12-06); null for a line not from the catalogue. */
  sku: string | null;
};

const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * How much a credit takes off a line's quantity (before waste), and what it is billed as (with waste). Boxes come off as
 * whole boxes of material (`boxes × box size` of what was ordered), so the quantity drops by that over (1 + waste).
 * Null when it would take off more than the line has.
 */
export function creditTakeOff(line: Pick<CreditLine, "qty" | "waste" | "boxSf">, target: Pick<CoTarget, "boxes" | "qty">): { qty: number; billed: number } | null {
  const factor = 1 + (line.waste || 0);
  let qty: number;
  if (ok(target.boxes) && target.boxes > 0) {
    if (!line.boxSf || line.boxSf <= 0) return null;
    qty = (target.boxes * line.boxSf) / factor;
  } else if (ok(target.qty) && target.qty > 0) qty = target.qty;
  else return null;
  qty = r2(qty);
  if (qty <= 0 || qty > line.qty + 0.005) return null;
  return { qty, billed: r2(qty * factor) };
}

/** The ready post for the Returns/Extras group after boxes come back (2026-12-02: EXTRA / RETURN / RECEIPT). */
export const returnPost = (ref: string | null, customer: string | null, boxes: number, what: string) =>
  `RETURN · ${[ref, customer].filter(Boolean).join(" ") || "PP-####"} · ${boxes} ${boxes === 1 ? "box" : "boxes"} ${what.replace(/\s+/g, " ").trim()}`;
