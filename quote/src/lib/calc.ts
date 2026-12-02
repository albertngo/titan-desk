/**
 * Quote maths. Pure, no I/O, and the ONLY place the app computes money.
 *
 * Every rule here mirrors a formula in the Airtable base, field for field, so the app and
 * Airtable agree to the cent (the quote page shows a parity check against Airtable's own
 * rollups). Change a formula here and in Airtable together, never one alone.
 *
 *   Quote Lines.Price Used   = IF({Unit Price}&"" = "", {Unit Price Snap}, {Unit Price})
 *   Quote Lines.Cost Used    = IF({Cost Override}&"" = "", {Unit Cost Snap}, {Cost Override})
 *   Quote Lines.Line Total   = blank for Note/Section/Exclusions; 0 when Include is off;
 *                              ROUND(min-charge-or Qty*(1+Waste)*PriceUsed, 2)
 *   Quote Lines.Line Cost    = blank/0 as above; Manual Cost wins when typed (0 too); else ROUND(Qty*(1+Waste)*CostUsed, 2)
 *   Quote Lines.HST Base Own   = Line Total of a Materials line without No HST, else 0
 *   Quote Lines.HST Base Quote = Line Total of every line outside Materials, else 0
 *   Quote Options.*          = the option-level formulas in `optionTotals` below
 *
 * A typed 0 is a value, only a blank box falls back to the card (Albert, 2026-11-21: a delivery cost typed as 0
 * left the profit where it was). Until then the formulas were IF({x}, …), which treats 0 as blank too;
 * `{x}&"" = ""` is true for a blank only, and `firstSet` / `isTyped` match it.
 */

import type { PaymentSchedule, PayHow } from "@/lib/pricing/schedule";

/**
 * Ontario HST and the 35 / 35 / remainder payment split, as hard-coded in the Airtable formulas.
 * Since 2026-10-27 a version can carry its own payment schedule (src/lib/pricing/schedule.ts); its
 * amounts are `stageAmounts` below. Airtable's Payment 1 / 2 / Final stay the default split, so the
 * parity check still compares like with like.
 */
export const HST_RATE = 0.13;
export const PAYMENT_SPLIT = 0.35;

/**
 * Work-type sections, in the order they appear everywhere: the quote view, the editor, the
 * "Add work" buttons and the Analysis tab (Albert, 2026-10-12). Install is the main work and
 * takes in refinishing, painting and sanding. Stairs is its own section again (Albert,
 * 2026-10-18): stair profiles on the preliminary and Stair Items in the editor live there.
 * Moulding (Albert, 2026-11-06: "Moulding be its own category; right under Install for the Flooring") holds the
 * baseboards, shoe mould, casing, quarter round and transitions, split out of Install.
 * Discounts (2026-11-04) holds discount items, lines priced below zero; screens show them as discount
 * rows by the price, never as a section of work (src/lib/pricing/discounts.ts).
 */
export const SECTIONS = ["Install", "Moulding", "Stairs", "Removal", "Disposal", "Prep", "Materials", "Delivery", "Other", "Private", "Discounts", "Exclusions"] as const;

/**
 * The Private section (Albert, 2026-10-22): lines priced like any other and counted in every total,
 * but never itemised for the customer. On everything they get, the included ones roll up into one
 * row in Other, named by the option (`privateLabel`, else the default below), with their total and
 * no quantity or unit price. A private line priced at zero is cost only and never shows at all.
 */
export const PRIVATE_SECTION = "Private";

export const DEFAULT_PRIVATE_LABEL = "Additional work";

/** What the customer's rolled-up row shows: the included Private lines' total, before discount. */
export function privateRollup(lines: LineInput[]): number {
  return round2(lines.filter((l) => sectionOf(l) === PRIVATE_SECTION).reduce((a, l) => a + (lineTotal(l) ?? 0), 0));
}

/** Older sections folded into Install, so lines saved under them still show (Albert, 2026-10-12). */
export const SECTION_ALIASES: Record<string, string> = { Refinish: "Install", Paint: "Install", Sand: "Install" };

/** The section a line shows under: aliases folded in, no section at all = "Unsorted". */
export function sectionOf(l: Pick<LineInput, "section">): string {
  if (!l.section) return "Unsorted";
  return SECTION_ALIASES[l.section] ?? l.section;
}

export type LineInput = {
  lineType: string | null;
  section: string | null;
  include: boolean;
  qty: number | null;
  /** Fraction, e.g. 0.1 for 10%. */
  waste: number | null;
  /** Rate override; blank means use the card (snap). */
  unitPrice: number | null;
  unitPriceSnap: number | null;
  unitCostSnap: number | null;
  /** Cost override; blank means use the card (snap). */
  costOverride: number | null;
  /** Whole-line cost; wins over everything when set. */
  manualCost: number | null;
  minChargeSnap: number | null;
  /** True when the line links to a Rate Card row, a Stair Item or a catalogue product. */
  hasSource: boolean;
  /**
   * Materials lines only (Albert, 2026-10-16): true = this material is not charged HST. A material
   * line's HST is its own choice (on unless ticked); every other line follows the quote's Show HST.
   * Absent reads as false.
   */
  noHst?: boolean;
  /**
   * Never the material of a payment schedule (Albert, 2026-11-26): set by `scheduleLines()` on every line of a stairs
   * option, whatever its section, so stairs never count toward a material deposit or its checks. Money and HST unchanged.
   */
  notMaterial?: boolean;
};

export type OptionTotals = {
  preDiscount: number;
  discount: number;
  subtotal: number;
  cost: number;
  profit: number;
  /** Percent, one decimal (21.7 means 21.7%). Null when the subtotal is not positive. */
  marginPct: number | null;
  hst: number;
  total: number;
  payment1: number;
  payment2: number;
  paymentFinal: number;
};

export type Flag = "OVR" | "UNIT" | "NOSRC";

/** Round half away from zero, like Airtable's ROUND. The nudge absorbs binary noise (1.005 → 1.01). */
export function round(x: number, places: number): number {
  const f = 10 ** places;
  const r = (Math.sign(x) * Math.round(Math.abs(x) * f + 1e-7)) / f;
  return r === 0 ? 0 : r; // never -0
}

export const round2 = (x: number) => round(x, 2);

/** Whether a number box was typed in: 0 counts, blank (null or undefined) does not. */
export const isTyped = (x: number | null | undefined): x is number => x !== null && x !== undefined;

function firstSet(a: number | null, b: number | null): number {
  return isTyped(a) ? a : (b ?? 0);
}

/** Note, Section and Exclusions rows carry text only: no price, no cost, no number. */
export function isPriced(l: Pick<LineInput, "lineType" | "section">): boolean {
  return !(l.lineType === "Note" || l.lineType === "Section" || l.section === "Exclusions");
}

export const priceUsed = (l: LineInput) => firstSet(l.unitPrice, l.unitPriceSnap);
export const costUsed = (l: LineInput) => firstSet(l.costOverride, l.unitCostSnap);

function extent(l: LineInput): number {
  return (l.qty ?? 0) * (1 + (l.waste ?? 0));
}

export function lineTotal(l: LineInput): number | null {
  if (!isPriced(l)) return null;
  if (!l.include) return 0;
  const base = extent(l) * priceUsed(l);
  const min = l.minChargeSnap ?? 0;
  return round2(min > 0 && base > 0 && base < min ? min : base);
}

export function lineCost(l: LineInput): number | null {
  if (!isPriced(l)) return null;
  if (!l.include) return 0;
  if (isTyped(l.manualCost)) return l.manualCost;
  return round2(extent(l) * costUsed(l));
}

export function lineFlags(l: LineInput): Flag[] {
  if (!isPriced(l)) return [];
  const flags: Flag[] = [];
  const rateOvr = isTyped(l.unitPrice) && !!l.unitPriceSnap && l.unitPrice !== l.unitPriceSnap;
  const costOvr = isTyped(l.costOverride) && !!l.unitCostSnap && l.costOverride !== l.unitCostSnap;
  if (rateOvr || costOvr) flags.push("OVR");
  const t = lineTotal(l) ?? 0;
  const c = lineCost(l) ?? 0;
  if (c > 0 && c > t) flags.push("UNIT");
  if (!l.hasSource && t > 0) flags.push("NOSRC");
  return flags;
}

/** Whether a line is charged HST: a material by its own choice, anything else by the quote's Show HST. */
/**
 * Whether an option charges HST (Albert, 2026-11-04: "ONLY apply for the option it is on. Not to all options"): its own
 * Charge HST when set, else the version's, as every option did before. Pass the result as `hstOn` below.
 */
export const optionHst = (q: { showHst: boolean }, o?: { showHst?: boolean } | null): boolean => o?.showHst ?? q.showHst;

export function chargesHst(l: LineInput, hstOn: boolean): boolean {
  return sectionOf(l) === "Materials" ? !l.noHst : hstOn;
}

/**
 * Option-level totals. `discountRate` is a fraction (0.11), applied to the pre-discount total.
 * HST is 13% of the taxed lines after the same discount; with every line taxed that is exactly
 * 13% of the subtotal, as before 2026-10-16.
 */
export function optionTotals(lines: LineInput[], discountRate: number, hstOn: boolean): OptionTotals {
  let pre = 0;
  let cost = 0;
  let taxed = 0;
  for (const l of lines) {
    const t = lineTotal(l) ?? 0;
    pre += t;
    cost += lineCost(l) ?? 0;
    if (chargesHst(l, hstOn)) taxed += t;
  }
  // Airtable: Discount = -ROUND(Pre * Rate, 2); Subtotal = ROUND(Pre - ROUND(Pre * Rate, 2), 2)
  const disc = round2(pre * discountRate);
  const subtotal = round2(pre - disc);
  const profit = round2(subtotal - cost);
  const marginPct = subtotal > 0 ? round(((subtotal - cost) / subtotal) * 100, 1) : null;
  // Airtable: HST = ROUND(ROUND(B - ROUND(B * Rate, 2), 2) * 0.13, 2), B = HST Base Own + IF(Show HST, HST Base Quote, 0)
  const hst = round2(round2(taxed - round2(taxed * discountRate)) * HST_RATE);
  const total = round2(subtotal + hst);
  const payment1 = round2(total * PAYMENT_SPLIT);
  const payment2 = round2(total * PAYMENT_SPLIT);
  const paymentFinal = round2(total - payment1 - payment2);
  return {
    preDiscount: round2(pre),
    discount: disc === 0 ? 0 : -disc,
    subtotal,
    cost: round2(cost),
    profit,
    marginPct,
    hst,
    total,
    payment1,
    payment2,
    paymentFinal,
  };
}

/**
 * The option's HST in two parts (Albert, 2026-12-01: "HST materials is one section… and then HST on labor for the
 * others"): the material lines (each with its own box) and everything else (the option's HST). `base` is what each is
 * charged on after the discount, whether it is charged or not, so the summary can say what ticking it would add; `hst` is
 * what it adds now. The two `hst` always add up to `optionTotals().hst` (labour takes the cent rounding leaves).
 * `taxed` / `count` are the material lines charged and in total.
 */
export function hstSplit(lines: LineInput[], discountRate: number, hstOn: boolean) {
  let mat = 0;
  let matTaxed = 0;
  let rest = 0;
  let taxedCount = 0;
  let count = 0;
  for (const l of lines) {
    const t = lineTotal(l) ?? 0;
    if (sectionOf(l) === "Materials") {
      mat += t;
      if (l.include) count += 1;
      if (chargesHst(l, hstOn)) {
        matTaxed += t;
        if (l.include) taxedCount += 1;
      }
    } else rest += t;
  }
  const after = (x: number) => round2(x - round2(x * discountRate));
  const all = optionTotals(lines, discountRate, hstOn).hst;
  const matHst = round2(after(matTaxed) * HST_RATE);
  return {
    materials: { base: after(mat), hst: matHst, taxed: taxedCount, count },
    labour: { base: after(rest), hst: round2(all - matHst), on: hstOn },
  };
}

/** Sum of line totals per section, in SECTIONS order; lines with no section land in "Unsorted". */
export function sectionTotals(lines: LineInput[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of lines) {
    const key = sectionOf(l);
    out.set(key, round2((out.get(key) ?? 0) + (lineTotal(l) ?? 0)));
  }
  return out;
}

export type ParityRow = { key: keyof OptionTotals; app: number | null; airtable: number | null };

/**
 * Where the app and Airtable disagree on an option. Money must match to the cent; margin to
 * its one decimal. An empty result is the shadow-mode pass condition.
 */
export function parityDiffs(app: OptionTotals, airtable: Partial<OptionTotals>): ParityRow[] {
  const out: ParityRow[] = [];
  for (const key of Object.keys(app) as (keyof OptionTotals)[]) {
    const a = app[key];
    const b = airtable[key] ?? null;
    const tol = key === "marginPct" ? 0.05 : 0.005;
    const same = a === null || b === null ? a === b : Math.abs(a - b) < tol;
    if (!same) out.push({ key, app: a, airtable: b });
  }
  return out;
}

/* ---------- the payment schedule (2026-10-27) ---------- */

/** One stage of a schedule with its money: `pct` is its share of the total, whole percent, for the words. */
export type StageAmount = {
  label: string;
  when: string;
  pay: PayHow;
  amount: number;
  pct: number;
  kind: "share" | "materials" | "amount" | "topUp" | "ofTotal" | "upTo" | "balance";
  /** A top-up's or a percent-of-total stage's own percent (2026-11-05), for restaging it later; null on every other kind. */
  target: number | null;
};

/**
 * The material a deposit can cover (Albert, 2026-10-27): the material lines billed with HST, after
 * the quote's discount, with their HST. A quote whose material carries no HST at all uses all of its
 * material the same way. Zero when there is no material.
 */
export function materialsDeposit(lines: LineInput[], discountRate: number, hstOn: boolean): number {
  const material = lines.filter((l) => isPriced(l) && l.include && sectionOf(l) === "Materials" && !l.notMaterial);
  const taxed = material.filter((l) => chargesHst(l, hstOn));
  const pool = taxed.length ? taxed : material;
  return pool.length ? optionTotals(pool, discountRate, hstOn).total : 0;
}

/**
 * A schedule's stages in dollars, for an option whose total (with HST) is `total`. Fixed amounts and
 * the material come first; each share is a percent of what is left after them (of the total, when
 * there are none); the balance is whatever remains, so the stages always add up to the total. With
 * the default schedule this is exactly payment1 / payment2 / paymentFinal.
 */
export function stageAmounts(schedule: PaymentSchedule, lines: LineInput[], discountRate: number, hstOn: boolean, total: number): StageAmount[] {
  const material = schedule.stages.some((s) => s.part.kind === "materials") ? materialsDeposit(lines, discountRate, hstOn) : 0;
  return restageAmounts(schedule, schedule.stages.map((s) => ({ amount: s.part.kind === "materials" ? material : null })), total);
}

/** What is wrong with a schedule's amounts on one option: a stage that would be negative. */
export function stageAmountProblems(stages: StageAmount[], optionName: string): string[] {
  const below = stages.find((s) => s.amount < 0);
  if (below) return [`On ${optionName} the ${below.label.toLowerCase()} would be less than nothing. Change the payment schedule.`];
  if (stages.length > 1 && stages[0].amount <= 0 && !(stages[1]?.kind === "topUp" && stages[1].amount > 0)) return [`On ${optionName} the deposit would be nothing. Change the payment schedule.`];
  return [];
}


/* ---------- acceptance (2026-10-27) ---------- */

/** An add-on the customer ticks when accepting: the price it was shown at (before HST) and whether HST is charged on it. */
export type AddOnInput = { amount: number; taxed: boolean };

/**
 * `bundle` (Albert, 2026-11-30): the bundle discount taken off, in dollars (positive), when two or more Parts were
 * accepted together; already out of `subtotal`, `hst` and `total`. Absent = none, as on every record before then.
 */
export type AcceptedTotals = { subtotal: number; hst: number; total: number; bundle?: number };

/* ---------- the bundle discount (Albert, 2026-11-30; vault 05_decisions/2026-11-30-quote-bundle-discount) ---------- */

/** One option taken in a bundle, as it was sent: its price before HST and its HST, and whether it charges HST on everything. */
export type BundleTake = { subtotal: number; hst: number; hstAll: boolean };

/** The bundle discount's money: what comes off, each option's share of it (in the order given), and the HST that goes with it. */
export type BundleMoney = { amount: number; shares: number[]; hstOff: number };

/**
 * The bundle discount spread over the options taken (2026-11-30): in proportion to each one's price before HST, the
 * last priced one taking the rounding, never more than they come to. Each share works as a discount item on its option:
 * on an option that charges HST on everything it lowers the HST at 13%; on one with HST on its materials only, or none,
 * it lowers nothing, as a discount line never did there. Null when there is nothing to take off, or fewer than two.
 */
export function bundleMoney(amount: number, options: BundleTake[]): BundleMoney | null {
  if (options.length < 2) return null;
  const weights = options.map((o) => Math.max(0, o.subtotal));
  const base = round2(weights.reduce((a, b) => a + b, 0));
  const off = round2(Math.min(Math.max(0, amount), base));
  if (!(off > 0)) return null;
  const shares = weights.map((w) => round2((off * w) / base));
  const last = weights.map((w, i) => (w > 0 ? i : -1)).filter((i) => i >= 0).at(-1)!;
  shares[last] = round2(shares[last] + round2(off - shares.reduce((a, b) => a + b, 0)));
  const hstOff = round2(options.reduce((a, o, i) => a + (o.hstAll ? round2(o.hst - round2((o.subtotal - shares[i]) * HST_RATE)) : 0), 0));
  return { amount: off, shares, hstOff };
}

/** Option totals (a blend of them, in Financials) with the bundle discount taken off as one more discount (2026-11-30). */
export function totalsWithBundle(t: OptionTotals, b: BundleMoney | null): OptionTotals {
  if (!b) return t;
  const subtotal = round2(t.subtotal - b.amount);
  const hst = round2(t.hst - b.hstOff);
  return {
    ...t,
    discount: round2(t.discount - b.amount),
    subtotal,
    profit: round2(subtotal - t.cost),
    marginPct: subtotal > 0 ? round(((subtotal - t.cost) / subtotal) * 100, 1) : null,
    hst,
    total: round2(subtotal + hst),
  };
}

/** Accepted totals with the bundle discount taken off (2026-11-30). The same totals when there is none. */
export function withBundle(t: AcceptedTotals, b: BundleMoney | null): AcceptedTotals {
  if (!b) return t;
  const subtotal = round2(t.subtotal - b.amount);
  const hst = round2(t.hst - b.hstOff);
  return { subtotal, hst, total: round2(subtotal + hst), bundle: b.amount };
}

/**
 * What the customer agrees to when accepting an option (Albert, 2026-10-27: "tick to add"): the
 * option as it was sent, plus each ticked add-on at exactly the price they were shown, with HST on
 * the ones that carry it. Nothing else is recomputed, so the accepted figures are the sent figures
 * when nothing is ticked.
 */
export function acceptedTotals(t: { subtotal: number; hst: number }, addOns: AddOnInput[]): AcceptedTotals {
  const extra = round2(addOns.reduce((a, x) => a + x.amount, 0));
  const taxed = round2(addOns.filter((x) => x.taxed).reduce((a, x) => a + x.amount, 0));
  const subtotal = round2(t.subtotal + extra);
  const hst = round2(t.hst + round2(taxed * HST_RATE));
  return { subtotal, hst, total: round2(subtotal + hst) };
}

/** What the payments between the deposit and the final are rounded to (2026-11-26), in dollars. See PaymentSchedule.round. */
export const PAYMENT_ROUND = 50;
const roundTo = (n: number, step: number) => round2(Math.round(n / step) * step);

/**
 * A frozen schedule applied to a new total: the stages already in dollars (a material deposit, a
 * fixed amount) keep the amount they were frozen at, the shares are taken again of what is left, and
 * the balance takes the rest. Used when add-ons are ticked at acceptance, and for a change after it
 * (where every stage but the balance is fixed). With the same total it gives the frozen amounts back.
 */
export function restageAmounts(schedule: PaymentSchedule, frozen: { amount: number | null }[], total: number): StageAmount[] {
  const fixed = schedule.stages.map((s, i) => (s.part.kind === "materials" ? Math.min(total, frozen[i]?.amount ?? 0) : s.part.kind === "amount" ? round2(s.part.amount) : null));
  const base = round2(total - fixed.reduce<number>((a, b) => a + (b ?? 0), 0));
  const amounts = schedule.stages.map((s, i) => (fixed[i] !== null ? fixed[i]! : s.part.kind === "share" ? round2(base * (s.part.pct / 100)) : 0));
  // In order (2026-11-05): a top-up brings what is paid so far up to its percent of the total, never below nothing; a
  // percent-of-total stage is that percent of the whole, never more than what is left.
  const last = schedule.stages.length - 1;
  // The deposit is the first stage and any top-ups right after it; it is never rounded.
  let depositEnd = 0;
  while (schedule.stages[depositEnd + 1]?.part.kind === "topUp") depositEnd++;
  const step = schedule.round ?? 0;
  schedule.stages.forEach((s, i) => {
    const before = round2(amounts.slice(0, i).reduce((a, b) => a + b, 0));
    if (s.part.kind === "topUp" || s.part.kind === "upTo") amounts[i] = Math.max(0, round2(total * (s.part.pct / 100) - before));
    if (s.part.kind === "ofTotal") amounts[i] = Math.max(0, Math.min(round2(total * (s.part.pct / 100)), round2(total - before)));
    // The payments between the deposit and the final, rounded to the nearest $50 (Albert, 2026-11-26: "so its easy to be
    // handed to the PM on site or even by emt. The last payment can make up for the difference"; then "rounding for
    // others should also happen. It especially helps if it is all cash"), never below nothing nor more than what is left.
    // A fixed amount or the material is never rounded.
    if (step > 0 && i > depositEnd && i < last && (s.part.kind === "share" || s.part.kind === "ofTotal" || s.part.kind === "upTo"))
      amounts[i] = Math.min(Math.max(0, roundTo(amounts[i], step)), Math.max(0, round2(total - before)));
  });
  amounts[last] = round2(total - amounts.slice(0, last).reduce((a, b) => a + b, 0));
  return schedule.stages.map((s, i) => ({
    label: s.label,
    when: s.when,
    pay: s.pay,
    amount: amounts[i],
    pct: total > 0 ? Math.round((amounts[i] / total) * 100) : 0,
    kind: s.part.kind,
    target: s.part.kind === "topUp" || s.part.kind === "ofTotal" || s.part.kind === "upTo" ? s.part.pct : null,
  }));
}

/* ---------- contractor payout cards (2026-11-04) ---------- */

/**
 * One payout line (Albert, 2026-11-04: the labour-only portion of each line item, for the contractor doing it): the
 * quantity at the payout rate, to the cent. A line with no rate or no quantity pays nothing. Not an Airtable formula:
 * payout cards live as JSON on the quote (src/lib/payout/cards.ts), so there is no rollup to agree with.
 */
export function payoutAmount(l: { qty: number | null; rate: number | null }): number {
  return round2((l.qty ?? 0) * (l.rate ?? 0));
}

/** A payout card's total: its ticked lines added up. */
export function payoutTotal(lines: { qty: number | null; rate: number | null; on: boolean }[]): number {
  return round2(lines.filter((l) => l.on).reduce((a, l) => a + payoutAmount(l), 0));
}

/* ---------- collecting on won and finished projects (2026-11-27) ---------- */

/**
 * The payments received on a project, added up to the cent (Albert, 2026-11-27, vault
 * 05_decisions/2026-11-27-quote-follow-the-payment-plan-and-mirror-ready-to-collect). Not an Airtable formula: the
 * payments are read from Notion's Master Payments Log, as the invoice and receipt already do.
 */
export function paidTotal(amounts: number[]): number {
  return round2(amounts.reduce((a, n) => a + (Number.isFinite(n) ? n : 0), 0));
}

/** One stage of the contract's payment plan against what has been paid: paid fills the stages in order. */
export type StageProgress = { label: string; when: string; pay: PayHow; amount: number; paid: number; state: "paid" | "part" | "open" };

export type PlanProgress = {
  stages: StageProgress[];
  /** The contract's total, HST in: what the customer pays. */
  total: number;
  paid: number;
  /** What is left on the contract, never below nothing. */
  balance: number;
  /** Every stage but the final one: what should be in by the first day on site (the second payment, 2026-11-27). */
  dueBeforeFinal: number;
  /** What is still owing of that, never below nothing. */
  secondOwing: number;
  /**
   * The deposit (2026-11-28): the first stage, with the top-ups that complete it when the caller says how many stages it
   * takes, and what of it is still owing. Nothing on a plan with no stages.
   */
  deposit: number;
  depositOwing: number;
};

/**
 * The contract's payment plan against the payments received (2026-11-27): each stage paid, part paid or open, the
 * balance, and what of the payments due by the first day on site is still owing. A stage with no dollar amount (a
 * range) counts as nothing. Within a cent counts as paid.
 */
export function planProgress(stages: { label: string; when: string; pay: PayHow; amount: number | null }[], total: number, paid: number, depositStages = 1): PlanProgress {
  let left = round2(paid);
  const out: StageProgress[] = stages.map((s) => {
    const amount = round2(s.amount ?? 0);
    const covers = round2(Math.max(0, Math.min(amount, left)));
    left = round2(left - covers);
    const state: StageProgress["state"] = amount - covers <= 0.01 ? "paid" : covers > 0 ? "part" : "open";
    return { label: s.label, when: s.when, pay: s.pay, amount, paid: covers, state };
  });
  const dueBeforeFinal = round2(out.slice(0, -1).reduce((a, s) => a + s.amount, 0));
  const balance = round2(total - paid);
  const second = round2(dueBeforeFinal - paid);
  const deposit = round2(out.slice(0, Math.max(1, depositStages)).reduce((a, s) => a + s.amount, 0));
  const depositLeft = round2(deposit - paid);
  return { stages: out, total: round2(total), paid: round2(paid), balance: balance <= 0.01 ? 0 : balance, dueBeforeFinal, secondOwing: second <= 0.01 ? 0 : second, deposit, depositOwing: depositLeft <= 0.01 ? 0 : depositLeft };
}

/* ---------- +C/O, the quick change order (2026-11-27) ---------- */

/** A C/O line's amount before HST, as the card previews it: quantity times rate, negative for a credit. */
export function coLineAmount(l: { qty: number; rate: number; kind: "work" | "credit" | "discount" }): number {
  const v = round2((Number.isFinite(l.qty) ? l.qty : 0) * (Number.isFinite(l.rate) ? Math.abs(l.rate) : 0));
  return l.kind === "work" ? v : -v;
}
