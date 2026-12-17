import { acceptedLabel, DISCOUNTS_SECTION, isAcceptedLine, isDiscountLine } from "@/lib/pricing/discounts";
import { cleanCopyBundle, copyBundle, type BundleOffer, type CopyBundle } from "@/lib/pricing/bundle";
import { DEFAULT_PRIVATE_LABEL, optionHst, PRIVATE_SECTION, SECTIONS, chargesHst, isPriced, lineTotal, optionTotals, priceUsed, privateRollup, round2, sectionOf, stageAmounts, type LineInput } from "@/lib/calc";
import type { CopyChange } from "@/lib/change/diff";
import { combinedPlan, defaultSchedule, MATERIAL_PURPOSE, MATERIAL_WHEN, optionPlan, payWords, sameSchedule, scheduleFacts, scheduleFor, type PayHow, type PaymentSchedule, type ScheduleFacts } from "@/lib/pricing/schedule";
import { areaOf, optionScope, scheduleLines, spaceKey, spaceOf, stairsOptionLines } from "@/lib/quotes/scope";
import type { Part, Quote, QuoteLine, QuoteOption, Scope } from "@/lib/quotes/types";
import { copyKind } from "./summary";

/**
 * The customer copy: exactly what a customer is sent, frozen on the version at send time
 * (Quote Versions → Customer Copy). The customer page and the PDF are drawn from it and from
 * nothing else, so what the customer sees can never drift from what was sent, and the public
 * side of the app never touches a live line.
 *
 * It is built from a whitelist. Cost, margin, profit, contractor, card rates, flags and
 * internal notes are never copied in; tests/send.test.ts checks that none of them can reach it.
 */

export const COPY_VERSION = 1;

export type CopyItem = {
  kind: "item";
  /** Running number across the option; optional add-ons are not numbered. */
  n: number | null;
  description: string;
  /** Room or area, and the note for the customer, joined. */
  note: string | null;
  /** Quantity including any waste allowance, so quantity × unit price is the amount. */
  qty: number | null;
  uom: string | null;
  /** Whole percent of waste included in `qty`, when there is any. */
  wastePct: number | null;
  /** Null when a minimum charge sets the amount instead, or on a lump-sum quote. */
  unitPrice: number | null;
  minimum: boolean;
  /** Null on a lump-sum quote (2026-10-22) for a counted line: the customer gets one price. An add-on keeps its price. */
  amount: number | null;
  /** An add-on the customer can choose: priced, not in the total. */
  optional: boolean;
  /** An add-on the customer ticked when accepting (2026-10-27): now part of the work, at the price shown. Only on an accepted copy. */
  added?: boolean;
  /**
   * Only where a material's HST differs from the rest of the quote (2026-10-16): "none" = no HST on
   * it while the quote charges HST; "plus" = HST on it while the quote does not. Absent otherwise.
   */
  hst?: "none" | "plus";
};
export type CopyText = { kind: "text"; text: string; note: string | null };
/** `total` is null on a lump-sum quote. */
/** `part`: on a joined contract (2026-10-31), which of the option's `parts` this section belongs to. */
export type CopySection = { name: string; total: number | null; lines: (CopyItem | CopyText)[]; part?: number };

/**
 * One option inside a joined contract (Albert, 2026-10-31: "all options should stay separate… so the customer
 * can tell what is for what"): its name, words and price before HST. Its sections carry its index as `part`.
 */
export type CopyPart = { name: string; description: string | null; subtotal: number; scope?: "Stairs"; part?: Part };

export type CopyTotals = {
  preDiscount: number;
  discount: number;
  subtotal: number;
  hst: number;
  total: number;
  payment1: number;
  payment2: number;
  paymentFinal: number;
  /**
   * Whether this option charges HST (Albert, 2026-11-04: "ONLY apply for the option it is on"). Every copy frozen since
   * carries it; absent = the copy's `showHst`, which every option followed before. Read it through hstOf().
   */
  hstCharged?: boolean;
};

/**
 * One stage of the payment schedule as the customer was sent it (2026-10-27). `amount` is null on a
 * preliminary's range, where the final price isn't known: a share then says its percent, the balance
 * says "the balance", and a material deposit says it is for the material.
 */
export type CopyStage = {
  label: string;
  when: string;
  pay: PayHow;
  amount: number | null;
  pct: number | null;
  kind: "share" | "materials" | "amount" | "topUp" | "ofTotal" | "upTo" | "balance";
  /** A top-up's or percent-of-total stage's own percent (2026-11-05), so it restages the same way. Absent on every other kind. */
  target?: number;
};

/** A stage with its money, as the copy keeps it: the target only on the kinds that have one. */
export const copyStage = (s: { label: string; when: string; pay: PayHow; amount: number | null; pct: number | null; kind: CopyStage["kind"]; target?: number | null }): CopyStage => ({
  label: s.label,
  when: s.when,
  pay: s.pay,
  amount: s.amount,
  pct: s.pct,
  kind: s.kind,
  ...(typeof s.target === "number" ? { target: s.target } : {}),
});

/** A preliminary's price as a range (2026-10-27): whole dollars, before HST and with it. */
export type CopyRange = { low: number; high: number; lowWithHst: number; highWithHst: number };

export type CopyOption = {
  /** The Quote Options record it was made from (2026-10-27), so an acceptance can name it. Never shown. Absent on older copies. */
  ref?: string;
  name: string;
  description: string | null;
  recommended: boolean;
  sections: CopySection[];
  exclusions: string[];
  totals: CopyTotals;
  /** On a preliminary only (Albert, 2026-10-27): what the customer is shown instead of one price. Absent on a copy frozen before then. */
  range?: CopyRange;
  /** The payment schedule (2026-10-27). Absent on a copy frozen before then: 35 / 35 / balance from `totals`. */
  schedule?: CopyStage[];
  /** This option's own schedule as defined (2026-11-26), what `schedule` was worked out from; used when it is accepted alone. Absent on older copies. */
  plan?: PaymentSchedule;
  /** What the combined schedule needs to know about it (2026-11-26), when it is accepted with others. Absent on older copies. */
  planFacts?: ScheduleFacts;
  /**
   * Flooring choices (2026-11-26): options sharing this key are one option offered in several floorings; the first of
   * them in the copy is shown first. `choiceLabel` is the flooring's name. Absent on an ordinary option.
   */
  choiceGroup?: string;
  choiceLabel?: string;
  /**
   * Choices on several installs (2026-11-30): one entry per install with choices, in order, naming the install and this
   * option's flooring for it, so the customer picks one per install. Absent with one set (`choiceLabel` says it all).
   */
  choiceSlots?: { install: string; label: string; /** Which flooring it is (its Choice Key): two may read the same. */ key?: string }[];
  /** The plank-width rule (2026-11-30): this option's install was given glue assist because its flooring is 7 in or wider. */
  widthGlue?: true;
  /** The email's view only (`emailView()` in plan.ts): how many floorings this option comes in. Never frozen. */
  floorings?: number;
  /** "Stairs" on a stairs option (2026-10-28); absent = Flooring, which every copy frozen before then is. */
  scope?: "Stairs";
  /** The part of the home (2026-10-30); absent = the scope stands for it, as on every copy frozen before then. */
  part?: Part;
  /**
   * A contract of two or more options (accepted picks, or a change with new work), kept apart (2026-10-31):
   * each option's name, words and price, its sections tagged with its index. Absent on one option, and on
   * copies frozen before then, whose sections were merged.
   */
  parts?: CopyPart[];
  /**
   * The option's discount items (2026-11-04): each with what comes off, as a negative amount, in line
   * order; a Contractor option's 10% is one of them. Shown as discount rows above the price, never as
   * lines. Absent when there are none, and on copies frozen before then.
   */
  discounts?: { label: string; amount: number }[];
};

/** The option's sections, by part (2026-10-31): one group per part on a joined contract, else one group of all. */
export function partGroups(o: Pick<CopyOption, "sections" | "parts">): { part: CopyPart | null; sections: CopySection[] }[] {
  if (!o.parts || o.parts.length < 2) return [{ part: null, sections: o.sections }];
  return o.parts.map((part, i) => ({ part, sections: o.sections.filter((s) => s.part === i) }));
}

export type Letterhead = {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  /** The logo in the email's header band (2026-10-22), an https URL; absent = the company name set as a wordmark. */
  logoUrl?: string | null;
};

export type CustomerCopy = {
  v: typeof COPY_VERSION;
  quoteNumber: string;
  version: number | null;
  basis: string | null;
  /** YYYY-MM-DD, Toronto. */
  sentOn: string;
  /** YYYY-MM-DD; null on a preliminary (Albert, 2026-10-22): an estimate has no good-until date and its link never expires. */
  validUntil: string | null;
  customer: { name: string | null; siteAddress: string | null; siteCity: string | null };
  /** "When are they planning to do the project?" as answered (2026-10-18); absent on older copies. */
  timing?: string | null;
  /** Fraction, e.g. 0.11. */
  discountRate: number;
  /** Why, in the customer's words, beside the Discount row (2026-10-22); absent when none was given. */
  discountReason?: string;
  /**
   * How the price is shown (2026-10-22). "lump", the default for every version since that day: the
   * customer sees what the work includes and one price for the project; counted lines carry no
   * unit price or amount, every line keeps its quantity (2026-11-04), sections carry no total,
   * the discount is shown above the price (2026-11-03; there were no discount rows before), add-ons
   * keep their price. "itemised": everything. Absent = itemised,
   * for copies frozen before this existed.
   */
  pricing?: "lump" | "itemised";
  /**
   * Whether the quote page offers the PDF (Albert, 2026-10-27): the sender's tick on the Send card, off by
   * default. Off = no Download PDF button and the file's link answers 404. The PDF is never attached to
   * the email. Absent = offered, for copies frozen before the choice existed.
   */
  pdf?: boolean;
  showHst: boolean;
  company: Letterhead;
  /**
   * The payment schedule it was sent with (2026-10-27), so ticked add-ons can be scheduled the same way. Absent = 35 / 35 /
   * balance. Since 2026-11-26 each option carries its own (`plan`) and this is only read for a copy whose options don't.
   */
  paymentSchedule?: PaymentSchedule;
  /** The combined schedule set on the version (2026-11-26), for two or more options accepted together. Absent = automatic on them. */
  combinedPlan?: PaymentSchedule;
  /**
   * The bundle discount (2026-11-30): dollars off when two or more Parts are accepted together, only the rules that can
   * apply to what was sent. Never on a preliminary. Absent = none, as on every copy frozen before then.
   */
  bundle?: CopyBundle;
  /**
   * A change after acceptance (2026-10-27): what changed since the contract it updates. Sent for the
   * customer's records; there is nothing to accept. Absent on every other copy.
   */
  change?: CopyChange;
  options: CopyOption[];
};

/**
 * No em dashes in anything the customer gets (Albert, 2026-11-04: "There should be NO em-dashes on any
 * of the wordings from anywhere"), including words typed into Airtable: a spaced one becomes a comma,
 * one between two words a hyphen. Line breaks are kept.
 */
export const noEmDash = (s: string) =>
  s
    .replace(/(\S)\u2014(?=\S)/g, "$1-")
    .replace(/[ \t]*\u2014[ \t]*/g, ", ")
    .replace(/^, |, $/gm, "");
const clean = (s: string | null | undefined) => noEmDash((s ?? "").replace(/\s+/g, " ").trim()).trim() || null;

/* ---------- a preliminary's range ---------- */

/**
 * A preliminary goes out as a range (Albert, 2026-10-27). Customers took a preliminary's one number
 * as the price, so a measured quote that came in higher read as a change. A measured quote rarely
 * comes in lower, and people read a range from its low end, so the calculated price sits just above
 * the bottom: 3% under it to 10% over it, the top never more than $3,000 over (a big job's range
 * would otherwise be too wide to mean anything), each end rounded outward to a round figure. It is
 * frozen on the copy like every other figure: a copy frozen before this has no range and keeps
 * showing its one price.
 */
export const RANGE_BELOW = 0.03;
export const RANGE_ABOVE = 0.1;
export const RANGE_ABOVE_CAP = 3000;

/** Round figures for a range's ends: $10 under $1,000, $50 under $10,000, $100 above. */
const rangeStep = (amount: number) => (amount < 1000 ? 10 : amount < 10000 ? 50 : 100);

/** Low rounded down and high rounded up; round2 first, so 1,000 × 1.1 is 1,100 and not a float a hair over it rounded up a step. */
const outward = (low: number, high: number, step: number) => ({ low: Math.max(0, Math.floor(round2(low) / step) * step), high: Math.ceil(round2(high) / step) * step });

/**
 * Stairs priced step by step (Albert, 2026-11-26: "I would actually use the number as the high point; since it is now
 * placed at the starting point to be high, then dropped to a lower price as a discount"): the calculated price is the top
 * and the price at `lowMargin` (a Settings dial, 40%) the bottom, never more than STAIRS_RANGE_CAP under the top. Null
 * when that leaves no more room than the usual range (the option is already near the margin), so the usual range holds.
 * Never a Stair Profile's staircase: those are guesses at an unseen staircase and keep the usual range (same day).
 */
export const STAIRS_RANGE_CAP = 0.2;
export function stairsRange(t: { subtotal: number; total: number; cost: number }, lowMargin: number): CopyRange | null {
  const price = t.subtotal;
  if (!(price > 0) || !(t.cost > 0) || !(lowMargin >= 0) || lowMargin >= 100) return null;
  const low = Math.max(t.cost / (1 - lowMargin / 100), price * (1 - STAIRS_RANGE_CAP));
  if (low >= price * (1 - RANGE_BELOW)) return null;
  const before = outward(low, price, rangeStep(price));
  const ratio = t.total / price;
  const after = outward(before.low * ratio, before.high * ratio, rangeStep(t.total));
  return { low: before.low, high: before.high, lowWithHst: after.low, highWithHst: after.high };
}

/** A stairs option priced step by step: Stair Items, and no Stair Profile's staircase on it (2026-11-26). */
export function perStepStairs(o: Pick<QuoteOption, "lines" | "scope" | "part">): boolean {
  const lines = o.lines.filter((l) => isPriced(l) && l.include);
  const profile = (l: QuoteLine) => l.sourceKind === "profile" || l.stairCategory === "Stair Profile";
  return optionScope(o) === "Stairs" && lines.some((l) => l.sourceKind === "stair" && !profile(l)) && !lines.some(profile);
}

export function priceRange(amount: number): { low: number; high: number } {
  return outward(amount * (1 - RANGE_BELOW), amount + Math.min(amount * RANGE_ABOVE, RANGE_ABOVE_CAP), rangeStep(amount));
}

/**
 * The range before HST from the price before HST; the range with HST is that range with the quote's
 * HST on it, so the two always agree (the cap applies to the price, not to the tax on it).
 */
export function copyRange(t: Pick<CopyTotals, "subtotal" | "total">): CopyRange {
  const before = priceRange(t.subtotal);
  const ratio = t.subtotal > 0 ? t.total / t.subtotal : 1;
  const after = outward(before.low * ratio, before.high * ratio, rangeStep(t.total));
  return { low: before.low, high: before.high, lowWithHst: after.low, highWithHst: after.high };
}

const whole = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** "$4,400": a range's ends are whole dollars. */
export const dollars = (n: number) => whole.format(n);

/** "$4,400 – $5,450". The text passes " to ": an en dash is not GSM-7 and would halve each segment. */
export function rangeText(low: number, high: number, sep = " – "): string {
  return `${dollars(low)}${sep}${dollars(high)}`;
}

/** A copy whose prices go as ranges: a preliminary frozen since 2026-10-27. */
export const isRange = (copy: Pick<CustomerCopy, "options">) => copy.options.some((o) => !!o.range);

/**
 * What the range means, in the same words on the page, the PDF and the email (Albert, 2026-10-27:
 * "it can be expected to be within this range"). It says where the price lands is decided at the
 * measure, never that it may come down: the range barely reaches below the price. A stairs-only
 * quote names stair things.
 */
export function rangeWhy(copy: Pick<CustomerCopy, "options">): string {
  const what = copyKind(copy) === "stairs" ? "the exact step count and the condition of the stairs" : "the exact square footage and the condition of the subfloor";
  return `Your final price can be expected to fall within the range below. What we confirm when we measure, like ${what}, decides where in it you land.`;
}

/** The preliminary note at the top of the page and the PDF. */
export const prelimNote = (copy: Pick<CustomerCopy, "options">) =>
  isRange(copy)
    ? `This is a preliminary estimate, based on what we know so far. ${rangeWhy(copy)} We confirm the final price once we have measured the space.`
    : "This is a preliminary estimate, based on what we know so far. We confirm the final price once we have measured the space.";

/** Priced sections in work order, as the quote page shows them; exclusions are listed separately. */
function sectionNames(lines: QuoteLine[]): string[] {
  const present = new Set(lines.filter((l) => isPriced(l) || l.lineType === "Note" || l.lineType === "Section").map(sectionOf));
  present.delete("Exclusions");
  // Private lines are never itemised: they roll up into one row in Other (copyOption, below).
  present.delete(PRIVATE_SECTION);
  // Discount items are discount rows above the price (2026-11-04), never lines.
  present.delete(DISCOUNTS_SECTION);
  const out: string[] = SECTIONS.filter((s) => present.has(s));
  if (present.has("Unsorted")) out.push("Unsorted");
  return out;
}

/** The schedule as the customer sees it: exact amounts, or on a range shares of the final price. */
function copyStages(schedule: PaymentSchedule, o: QuoteOption, discountRate: number, showHst: boolean, total: number, ranged: boolean): CopyStage[] {
  const stages = stageAmounts(schedule, scheduleLines(o), discountRate, showHst, total);
  return stages.map((s, i) => {
    const part = schedule.stages[i].part;
    return copyStage({ ...s, amount: ranged ? null : s.amount, pct: ranged ? (part.kind === "share" || part.kind === "ofTotal" ? part.pct : null) : s.pct });
  });
}

/** "35%", "$4,898.00", "the balance": a stage's figure on the page, the PDF and the email. */
export function stageFigure(s: CopyStage, money: (n: number) => string): string {
  if (s.amount !== null) return money(s.amount);
  if (s.kind === "balance") return "The balance";
  if (s.kind === "materials") return "Your materials";
  if (s.kind === "topUp" || s.kind === "upTo") return s.target ? `Up to ${s.target}% in all` : "";
  return s.pct !== null ? `${s.pct}%` : "";
}

/**
 * The line under a stage's name: when it is due, and how it is paid when that is said. A Materials stage still on the
 * preset's words says what it is for instead (2026-11-22, MATERIAL_PURPOSE); words staff typed, and the material-first
 * words, stay as they are.
 */
export const stageNote = (s: Pick<CopyStage, "when" | "pay"> & { kind?: CopyStage["kind"] }) => {
  const when = s.kind === "materials" && s.when === MATERIAL_WHEN ? `On acceptance, ${MATERIAL_PURPOSE}` : s.when;
  return [when, payWords(s.pay)].filter(Boolean).join(", ");
};

/** A copy frozen before schedules existed reads as the old 35 / 35 / balance, from its own totals. */
export function stagesOf(o: CopyOption): CopyStage[] {
  if (o.schedule?.length) return o.schedule;
  const t = o.totals;
  const share = (part: number) => (t.total > 0 ? Math.round((part / t.total) * 100) : 35);
  const range = Boolean(o.range);
  return [
    { label: "Deposit", when: "", pay: null, amount: range ? null : t.payment1, pct: range ? 35 : share(t.payment1), kind: "share" },
    { label: "Second payment", when: "", pay: null, amount: range ? null : t.payment2, pct: range ? 35 : share(t.payment2), kind: "share" },
    { label: "Final payment", when: "", pay: null, amount: range ? null : t.paymentFinal, pct: null, kind: "balance" },
  ];
}

/**
 * A preliminary's stairs option goes as its words only (Albert, 2026-11-07: "For preliminary stairs; can we NOT put
 * ANY line items in the customer sent copy. The only thing that goes out is the original wordings. That are preset
 * from the old mobile quote"): the description `stairDescription()` wrote from the old GHL stairs prompt
 * (src/lib/quick/stairs.ts), no line, quantity or add-on. One with no description keeps its lines, so the customer is
 * never sent an option that says nothing.
 */
export const wordsOnly = (o: QuoteOption, preliminary: boolean): boolean =>
  preliminary && optionScope(o) === "Stairs" && Boolean(noEmDash(o.description ?? "").trim());

function copyOption(given: QuoteOption, discountRate: number, showHst: boolean, lumpSum = false, ranged = false, schedule: PaymentSchedule = defaultSchedule(), preliminary = false, stairsLowMargin: number | null = null): CopyOption {
  let n = 0;
  // A stairs option never shows a rate (Albert, 2026-11-06: "any additional work PRIVATE section should never show
  // rates. It should be the same as the rule for the stairs items"), and has no Private or Other section (same day:
  // "simply eliminate the PRIVATE logic in stairs altogether"): `stairsOptionLines()` reads those lines as Stairs lines,
  // so they go as stair lines do, words and quantity, no rate. Any other section on it goes the same way. Add-ons still
  // say their price. The money is unchanged: a line's section never enters a total.
  const stairsOption = optionScope(given) === "Stairs";
  const o: QuoteOption = stairsOption ? { ...given, lines: stairsOptionLines(given.lines) } : given;
  const sections: CopySection[] = [];
  const words = wordsOnly(given, preliminary);
  for (const name of words ? [] : sectionNames(o.lines)) {
    const lines: (CopyItem | CopyText)[] = [];
    const merged = new Map<string, CopyItem>();
    let total = 0;
    for (const l of o.lines.filter((x) => sectionOf(x) === name)) {
      const note = clean([l.area, l.clientNote].filter(Boolean).join(" · "));
      if (!isPriced(l)) {
        const text = clean(l.description);
        if (text) lines.push({ kind: "text", text, note: clean(l.clientNote) });
        continue;
      }
      // An add-on is shown at the price it would add; it is not counted.
      const amount = lineTotal({ ...l, include: true }) ?? 0;
      // An unticked line is dropped from everything the customer gets (Albert, 2026-11-07: "unticked means dropped from
      // what they see. Nothing to do with optional logic right now"). Copies frozen before keep their Optional lines,
      // and the add-on code that reads them stays.
      if (!l.include) continue;
      const extent = (l.qty ?? 0) * (1 + (l.waste ?? 0));
      const price = priceUsed(l);
      // calc.ts charges the minimum when the line comes in under it; say so rather than show a price that doesn't multiply out.
      const minimum = (l.minChargeSnap ?? 0) > 0 && extent * price > 0 && extent * price < (l.minChargeSnap ?? 0);
      const qty = l.qty === null ? null : round2(extent);
      if (l.include) total += amount;
      // Lump sum: a counted line shows what it is and how much, never what it costs. An add-on must still say its price.
      // Stairs are always one price (Albert, 2026-10-28): a breakdown itemises the flooring only.
      const lump = (lumpSum || name === "Stairs" || stairsOption) && l.include;
      // Quantities always show (Albert, 2026-11-04: "no matter what view is sent to the customer. The quantities are always
      // shown. Stairs never has line item PRICING but will always show the quantities of each line item"): every section,
      // lump sum, preliminary and breakdown alike. This replaces the 2026-10-22 rule of quantities on the scope sections only.
      // One wording, one line (Albert, 2026-11-02: "consolidate the steps to just be one generic step … and then just combine
      // the quantity"): Stair Items that share a Customer Wording read as one line, their quantities and amounts added.
      // The unit is part of the key now that the quantity shows, so steps and feet are never added together.
      // Rates on a flooring option (Albert, 2026-11-07, settled: "Measured lumpsum should ONLY show material section
      // rates. NEVER other sections. hence the lumpsum"): any lump sum, a preliminary included, shows a Materials line's
      // rate and every other line's quantity only; a breakdown shows every rate and amount. A preliminary shows no line
      // amount at all. Stairs lines and stairs options never show a price.
      const stairLine = name === "Stairs" || stairsOption;
      const shownRate = !minimum && (name === "Materials" || (!lumpSum && !stairLine));
      const noAmount = lump || (preliminary && !stairsOption);
      const wording = name === "Stairs" ? clean(l.customerWording) : null;
      const key = wording ? [wording.toLowerCase(), (clean(l.uom) ?? "").toLowerCase(), l.include, note ?? "", chargesHst(l, showHst)].join("|") : null;
      const same = key ? merged.get(key) : undefined;
      if (same) {
        same.qty = same.qty !== null && qty !== null ? round2(same.qty + qty) : null;
        same.amount = same.amount !== null ? round2(same.amount + amount) : null;
        if (same.unitPrice !== price) same.unitPrice = null;
        same.minimum = false;
        same.wastePct = null;
        continue;
      }
      const item: CopyItem = {
        kind: "item",
        n: l.include ? ++n : null,
        description: wording ?? clean(l.description) ?? "Item",
        note,
        qty,
        uom: clean(l.uom),
        wastePct: l.waste ? Math.round(l.waste * 100) : null,
        // A material always shows its rate (Albert, 2026-11-04: "Material Rates in the material section should ALWAYS
        // show the rate; no matter what the form the quote is sending in"): lump sum and preliminary too, never its amount.
        unitPrice: shownRate ? price : null,
        minimum: noAmount ? false : minimum,
        amount: noAmount ? null : amount,
        optional: !l.include,
        ...(chargesHst(l, showHst) !== showHst ? { hst: showHst ? ("none" as const) : ("plus" as const) } : {}),
      };
      lines.push(item);
      if (key) merged.set(key, item);
    }
    if (lines.length) sections.push({ name: name === "Unsorted" ? "Other" : name, total: lumpSum || name === "Stairs" || stairsOption ? null : round2(total), lines });
  }
  // The Private section as the customer sees it (2026-10-22): one row in Other, the option's name for it, the total, nothing else.
  // On a lump sum there is no row at all (Albert, 2026-10-22): the amount is already inside the one price.
  // A stairs option's Private lines (2026-11-06) are never shown, not even as this row: they are inside the stairs price.
  const hidden = lumpSum || stairsOption ? 0 : privateRollup(o.lines);
  if (hidden > 0) {
    let other = sections.find((s) => s.name === "Other");
    if (!other) {
      other = { name: "Other", total: lumpSum ? null : 0, lines: [] };
      sections.push(other);
    }
    other.lines.push({ kind: "item", n: ++n, description: clean(o.privateLabel) ?? DEFAULT_PRIVATE_LABEL, note: null, qty: null, uom: null, wastePct: null, unitPrice: null, minimum: false, amount: lumpSum ? null : hidden, optional: false });
    if (other.total !== null) other.total = round2(other.total + hidden);
  }
  const t = optionTotals(o.lines, discountRate, showHst);
  const discounts = o.lines
    .filter((l) => isDiscountLine(l) && l.include)
    // The accepted price discount (2026-11-04) reads "Discount · reason", in dollars like every discount.
    .map((l) => ({ label: isAcceptedLine(l) ? noEmDash(acceptedLabel(l.clientNote)) : (clean(l.description) ?? "Discount"), amount: round2(lineTotal(l) ?? 0) }))
    .filter((d) => d.amount < 0);
  return {
    ref: o.id,
    name: clean(o.name) ?? "Option",
    description: noEmDash(o.description ?? "").trim() || null,
    recommended: o.recommended,
    sections,
    exclusions: o.lines.filter((l) => l.section === "Exclusions").flatMap((l) => clean(l.description) ?? []),
    totals: {
      preDiscount: t.preDiscount,
      discount: t.discount,
      subtotal: t.subtotal,
      hst: t.hst,
      total: t.total,
      payment1: t.payment1,
      payment2: t.payment2,
      paymentFinal: t.paymentFinal,
      hstCharged: showHst,
    },
    // A preliminary is shown as a range (2026-10-27); the totals stay exact underneath for the record.
    // Stairs priced step by step range down to the margin set in Settings (2026-11-26); everything else the usual range.
    ...(ranged && t.subtotal > 0 ? { range: (stairsLowMargin !== null && perStepStairs(given) ? stairsRange(t, stairsLowMargin) : null) ?? copyRange(t) } : {}),
    schedule: copyStages(schedule, o, discountRate, showHst, t.total, ranged && t.subtotal > 0),
    plan: schedule,
    planFacts: scheduleFacts({ lines: scheduleLines(o), showHst, discountRate }),
    ...(o.choiceGroup ? choiceFields(o) : {}),
    ...(o.lines.some((l) => l.glueByWidth && l.include) ? { widthGlue: true as const } : {}),
    ...(optionScope(o) === "Stairs" ? { scope: "Stairs" as const } : {}),
    ...(o.part ? { part: o.part } : {}),
    ...(discounts.length ? { discounts } : {}),
  };
}

/**
 * An option offered in several floorings (2026-11-26): its group, its flooring's name and, with choices on several
 * installs (2026-11-30), each install's name and this option's flooring for it ("Oak 7in + Vinyl B" as the label).
 */
function choiceFields(o: QuoteOption): Pick<CopyOption, "choiceGroup" | "choiceLabel" | "choiceSlots"> {
  const floors = o.lines.filter((l) => l.choiceLine);
  const word = (l: QuoteLine) => clean(l.customerWording ?? l.description ?? null);
  const label = floors.map(word).filter(Boolean).join(" + ") || o.name;
  if (floors.length < 2) return { choiceGroup: o.choiceGroup!, choiceLabel: label };
  const installOf = (f: QuoteLine) => o.lines.find((l) => l.link && l.link === f.link && l.section !== "Materials" && !l.choiceLine);
  const slots = floors.map((f, i) => {
    const inst = installOf(f);
    const name = inst ? `${(word(inst) ?? "Install").split(" · ")[0]}${clean(inst.area) ? ` (${clean(inst.area)})` : ""}` : `Flooring ${i + 1}`;
    return { install: name, label: word(f) ?? `Flooring ${i + 1}`, ...(f.choiceKey ? { key: f.choiceKey } : {}) };
  });
  return { choiceGroup: o.choiceGroup!, choiceLabel: label, choiceSlots: slots };
}

/* ---------- scopes (2026-10-28) ---------- */

/** The scope a frozen option counts as. */
export const scopeOf = (o: Pick<CopyOption, "scope">): Scope => (o.scope === "Stairs" ? "Stairs" : "Flooring");

/** What a frozen option is an alternative within: its area and scope (2026-12-17, `spaceKey()`), else its scope. */
export const partOf = (o: Pick<CopyOption, "scope" | "part">): string => spaceKey(areaOf(o.part), scopeOf(o));

/** Every option of a copy as the bundle discount reads it (2026-11-30): its Part, its record and its name. */
export const bundleOffers = (copy: Pick<CustomerCopy, "options">): BundleOffer[] => copy.options.map((o, i) => ({ part: partOf(o), ref: o.ref ?? null, name: optionTitle(copy, i) }));

/**
 * The bundle discount a copy offers its customer (2026-11-30), or null: a measured quote still to accept, with two or
 * more Parts, never a change or an accepted contract (whose one option already carries what was taken off).
 */
export function offeredBundle(copy: Pick<CustomerCopy, "options" | "bundle" | "basis" | "change">): CopyBundle | null {
  if (!copy.bundle || copy.change || copy.basis === "Preliminary") return null;
  return new Set(copy.options.map(partOf)).size > 1 ? copy.bundle : null;
}
export const partKeys = (options: { part: string }[]): string[] => [...new Set(options.map((o) => o.part))];

/**
 * The words for choosing within one space. With no area: "Which flooring option?" and "No flooring for now". Within an
 * area (2026-12-17) the area is the box's heading, so the question is the scope alone ("Flooring", "Stairs") and the
 * way out names both: "No main floor stairs for now". `label` is for staff: "Main floor · Stairs".
 */
export function partWords(part: string): { which: string; none: string; label: string } {
  const { area, scope } = spaceOf(part);
  const lower = scope.toLowerCase();
  return area === null
    ? { which: `Which ${lower} option?`, none: `No ${lower} for now`, label: `${scope} option` }
    : { which: scope, none: `No ${area.toLowerCase()} ${lower} for now`, label: `${area} · ${scope}` };
}

/** The scopes a copy offers, flooring first. */
export const scopesOf = (copy: Pick<CustomerCopy, "options">): Scope[] => (["Flooring", "Stairs"] as Scope[]).filter((s) => copy.options.some((o) => scopeOf(o) === s));

/** A copy with both flooring and stairs options: the customer takes up to one of each, and the page groups them. */
export const isSplit = (copy: Pick<CustomerCopy, "options">) => scopesOf(copy).length > 1;

/**
 * Each scope's price on its own (Albert, 2026-10-28: "The preliminary price should show separately for
 * each scope"), for the email and the text: one option's range or price, or the lowest of several as
 * "from". `phrase` is "$5,800 – $6,600 + HST" or "from $2,100 + HST"; the text passes " to ".
 */
export function scopeLeads(copy: Pick<CustomerCopy, "options" | "showHst">, money: (n: number) => string, sep = " – "): { scope: Scope; count: number; phrase: string }[] {
  return scopesOf(copy).map((scope) => {
    const mine = copy.options.filter((o) => scopeOf(o) === scope);
    const leads = mine.map((o) => leadPrice(copy, o.totals));
    const tag = leads[0].tag;
    if (mine.length === 1) return { scope, count: 1, phrase: `${mine[0].range ? rangeText(mine[0].range.low, mine[0].range.high, sep) : money(leads[0].amount)} ${tag}` };
    const low = Math.min(...mine.map((o, i) => o.range?.low ?? leads[i].amount));
    return { scope, count: mine.length, phrase: `from ${mine.some((o) => o.range) ? dollars(low) : money(low)} ${tag}` };
  });
}

/**
 * The schedule a quote is paid by (2026-11-05): its own, else the automatic one from its options' HST
 * (`autoSchedule()`: cash with no HST, the material first when only the material carries it or when it costs the
 * 35% deposit or more).
 */
export const quoteSchedule = (q: { schedule?: PaymentSchedule | null; showHst: boolean; discountRate?: number; options: ScheduleOption[] }): PaymentSchedule =>
  scheduleFor(q.schedule, q.options.map((o) => ({ lines: scheduleLines(o), showHst: optionHst(q, o), discountRate: q.discountRate ?? 0 })));

/** What the schedule reads of an option: its lines (stairs never count as material, `scheduleLines()`), scope and HST. */
type ScheduleOption = { lines: (LineInput & Parameters<typeof scheduleLines>[0]["lines"][number])[]; showHst?: boolean; scope?: Scope | null; part?: Part | null };

/**
 * One option's schedule (Albert, 2026-11-26): its own, else the version-wide one of a version saved before then, else
 * automatic for that option alone. Every option's money, page, PDF and send checks use this.
 */
export const optionSchedule = (
  q: { schedule?: PaymentSchedule | null; showHst: boolean; discountRate?: number },
  o: ScheduleOption & { schedule?: PaymentSchedule | null },
): PaymentSchedule => optionPlan(q.schedule, o.schedule, { lines: scheduleLines(o), showHst: optionHst(q, o), discountRate: q.discountRate ?? 0 });

/** The combined schedule (2026-11-26) for these options taken together: the version's, else automatic on them. */
export const quoteCombined = (
  q: { combined?: PaymentSchedule | null; showHst: boolean; discountRate?: number },
  options: ScheduleOption[],
): PaymentSchedule => combinedPlan(q.combined, options.map((o) => ({ lines: scheduleLines(o), showHst: optionHst(q, o), discountRate: q.discountRate ?? 0 })));

/**
 * The copy's options as the customer counts them (2026-11-26): an option offered in several floorings is one entry, its
 * members' indexes in order, the first shown first. `no` is its number ("Option 2"), counted over entries.
 */
export type OptionEntry = { no: number; members: number[] };
export function optionEntries(copy: Pick<CustomerCopy, "options">): OptionEntry[] {
  const out: OptionEntry[] = [];
  const byKey = new Map<string, OptionEntry>();
  copy.options.forEach((o, i) => {
    const e = o.choiceGroup ? byKey.get(o.choiceGroup) : undefined;
    if (e) return void e.members.push(i);
    const fresh = { no: out.length + 1, members: [i] };
    out.push(fresh);
    if (o.choiceGroup) byKey.set(o.choiceGroup, fresh);
  });
  return out;
}

/** An option's number and its name with its flooring when it is one of several ("Main floor: Vinyl SPC"). */
export function optionNo(copy: Pick<CustomerCopy, "options">, index: number): number {
  return optionEntries(copy).find((e) => e.members.includes(index))?.no ?? index + 1;
}
export function optionTitle(copy: Pick<CustomerCopy, "options">, index: number): string {
  const o = copy.options[index];
  const e = optionEntries(copy).find((x) => x.members.includes(index));
  return o.choiceLabel && e && e.members.length > 1 ? `${o.name}: ${o.choiceLabel}` : o.name;
}

/** "Flooring options", "Stairs option": the heading over a scope's options. */
export const scopeHeading = (scope: Scope, count: number) => `${scope} option${count === 1 ? "" : "s"}`;

/**
 * `at.range`: false when the sender chose the exact price for a preliminary instead of its range
 * (Albert, 2026-10-27: "an option to give the customer no range and just the quote, but default is
 * always the range"). Absent = the range. A measured quote never has one.
 */
export function customerCopy(quote: Quote, at: { sentOn: string; validUntil: string | null; company: Letterhead; range?: boolean; pdf?: boolean; stairsLowMargin?: number | null }): CustomerCopy {
  const prelim = quote.basis === "Preliminary";
  // A preliminary is always a lump sum (Albert, 2026-10-27): its line prices would add up to the one
  // price inside the range. Only a measured quote can go with the breakdown.
  const lump = prelim || quote.itemised !== true;
  const name = clean([quote.link?.firstName, quote.link?.lastName].filter(Boolean).join(" ")) ?? clean(quote.customerName);
  // Flooring options first, then stairs (2026-10-28), so each scope reads as one group; order within a scope is kept.
  const options = [...quote.options]
    .sort((a, b) => (optionScope(a) === optionScope(b) ? 0 : optionScope(a) === "Flooring" ? -1 : 1))
    .map((o) => copyOption(o, quote.discountRate, optionHst(quote, o), lump, prelim && at.range !== false, optionSchedule(quote, o), prelim, at.stairsLowMargin ?? null));
  const bundle = copyBundle(quote.bundle, quote.basis, bundleOffers({ options }));
  return {
    v: COPY_VERSION,
    quoteNumber: quote.link?.quoteNumber ?? quote.quoteId ?? "Quote",
    version: quote.version,
    basis: quote.basis,
    sentOn: at.sentOn,
    validUntil: quote.basis === "Preliminary" ? null : at.validUntil,
    customer: { name, siteAddress: clean(quote.siteAddress), siteCity: clean(quote.siteCity) },
    ...(quote.link?.projectTiming ? { timing: quote.link.projectTiming } : {}),
    discountRate: quote.discountRate,
    ...(clean(quote.discountReason) ? { discountReason: clean(quote.discountReason)! } : {}),
    pricing: lump ? "lump" : "itemised",
    pdf: at.pdf === true,
    // Each option says its own HST in its totals (2026-11-04); this is true only when every option charges it.
    showHst: quote.options.length ? quote.options.every((o) => optionHst(quote, o)) : quote.showHst,
    company: at.company,
    // Frozen whenever it is not the plain 35 / 35 / 30 (2026-11-05: an automatic schedule is frozen like a picked one).
    ...(!sameSchedule(quoteSchedule(quote), defaultSchedule()) ? { paymentSchedule: quoteSchedule(quote) } : {}),
    ...(quote.combined ? { combinedPlan: quote.combined } : {}),
    ...(bundle ? { bundle } : {}),
    options,
  };
}

/** Whether an option's totals charge HST (2026-11-04): its own, else the copy's, for copies frozen before. */
export const hstOf = (copy: Pick<CustomerCopy, "showHst">, t: Pick<CopyTotals, "hstCharged">): boolean => t.hstCharged ?? copy.showHst;

/** What an option's HST is on: all of it, only its materials, or nothing. "part" is for the Accept panel: some of it, add-ons included. */
export type HstOn = "all" | "materials" | "part" | null;
export const hstOn = (copy: Pick<CustomerCopy, "showHst">, t: Pick<CopyTotals, "hst" | "hstCharged">): HstOn => (hstOf(copy, t) ? "all" : t.hst !== 0 ? "materials" : null);

/**
 * Where the HST of options taken together is charged, under the HST line (Albert, 2026-11-28: "HST should show (on which
 * option only if it is one or the other or just on materials, etc) Clarity"; then "right beside the HST on the same
 * line"): "HST on Option 1's materials only", "HST on Option 2 only", "HST on Option 1 and Option 3's materials only". Null when it needs no words: no HST at all, or every
 * option taken carries it in full.
 */
export function hstWhere(items: { no: number; on: HstOn }[]): string | null {
  const taxed = items.filter((i) => i.on);
  if (!taxed.length || (taxed.length === items.length && taxed.every((i) => i.on === "all"))) return null;
  const words = taxed.map((i) => (i.on === "all" ? `Option ${i.no}` : i.on === "materials" ? `Option ${i.no}'s materials` : `part of Option ${i.no}`));
  const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
  return `on ${list} only`;
}

/** The HST row of an option's totals: an option with HST off may still charge it on some materials. */
export function hstRow(copy: Pick<CustomerCopy, "showHst">, t: Pick<CopyTotals, "hst" | "hstCharged">): { label: string; amount: number | null } {
  if (hstOf(copy, t)) return { label: "HST (13%)", amount: t.hst };
  if (t.hst !== 0) return { label: "HST (13%) on materials", amount: t.hst };
  return { label: "HST", amount: null };
}

/** The quote page offers the PDF: ticked when sent, or frozen before the choice existed (2026-10-27). */
export const offersPdf = (copy: Pick<CustomerCopy, "pdf">) => copy.pdf !== false;

/** A lump-sum copy: descriptions, then the price. A copy with no `pricing` was frozen before the choice existed and is itemised. */
export const isLump = (copy: Pick<CustomerCopy, "pricing">) => copy.pricing === "lump";

/** The Discount row's label: the rate, and the reason when one was given ("Discount (10%) · Fall promotion"). */
export const discountLabel = (copy: Pick<CustomerCopy, "discountRate" | "discountReason">) =>
  `Discount (${Math.round(copy.discountRate * 1000) / 10}%)${copy.discountReason ? ` · ${copy.discountReason}` : ""}`;

/**
 * The discount rows above an option's price (Albert, 2026-11-03: "All quote links and PDF should show the
 * client what the discounts are"). Every customer page and PDF shows them: itemised, lump sum and a
 * preliminary's range alike; none when there is no discount. A lump sum shows the price before the
 * discount and the discount, so the one price still reads as the price. A range never shows an exact
 * figure (2026-10-27): its discount gives the rate and the reason, and says it is already in the range,
 * since a dollar amount would give the exact price away.
 */
export function discountRows(copy: Pick<CustomerCopy, "discountRate" | "discountReason" | "pricing">, o: Pick<CopyOption, "totals" | "range" | "discounts">, money: (n: number) => string): { label: string; value: string; disc: boolean }[] {
  const t = o.totals;
  // Discount items (2026-11-04) come first, each its own row; the price before discount is the list
  // price before any of them, so the rows add up to the price.
  const items = o.discounts ?? [];
  if (t.discount === 0 && !items.length) return [];
  if (o.range) return [...items.map((d) => ({ label: d.label, value: "Included in the range", disc: true })), ...(t.discount !== 0 ? [{ label: discountLabel(copy), value: "Included in the range", disc: true }] : [])];
  const before = round2(t.preDiscount - items.reduce((a, d) => a + d.amount, 0));
  return [
    { label: `${isLump(copy) ? "Price" : "Subtotal"} before discount`, value: money(before), disc: false },
    ...items.map((d) => ({ label: d.label, value: money(d.amount), disc: true })),
    ...(t.discount !== 0 ? [{ label: discountLabel(copy), value: money(t.discount), disc: true }] : []),
  ];
}

/** Under an option's total: what it includes. */
export const hstWord = (copy: Pick<CustomerCopy, "showHst">, t: Pick<CopyTotals, "hst" | "hstCharged">) =>
  hstOf(copy, t) ? "incl. HST" : t.hst !== 0 ? "incl. HST on materials" : "before HST";

/**
 * The price the email and the text lead with (Albert, 2026-10-24): before HST, with "+ HST" after it,
 * the way contractors quote and customers compare. HST charged only on materials says so; a quote
 * that charges no HST at all says "before HST", as everywhere else. The customer page and PDF keep
 * their own totals block (hstWord / hstRow).
 */
export function leadPrice(copy: Pick<CustomerCopy, "showHst">, t: Pick<CopyTotals, "subtotal" | "hst" | "total" | "hstCharged">): { amount: number; tag: string; addsHst: boolean } {
  if (hstOf(copy, t)) return { amount: t.subtotal, tag: "+ HST", addsHst: true };
  if (t.hst !== 0) return { amount: t.subtotal, tag: "+ HST on materials", addsHst: true };
  return { amount: t.subtotal, tag: "before HST", addsHst: false };
}

/** The words a line carries when its HST differs from the quote's. */
export const itemHstNote = (l: Pick<CopyItem, "hst">) => (l.hst === "none" ? "no HST" : l.hst === "plus" ? "plus HST" : null);

/** Airtable long text holds 100,000 characters; a copy that won't fit is refused, never cut. */
export const COPY_MAX_CHARS = 95_000;

export function serializeCopy(copy: CustomerCopy): string {
  return JSON.stringify(copy);
}

/** Read a stored copy back. Anything that isn't a copy this code wrote reads as null. */
export function parseCopy(raw: string | null): CustomerCopy | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as CustomerCopy;
    if (c?.v !== COPY_VERSION || typeof c.quoteNumber !== "string" || !Array.isArray(c.options) || !c.company) return null;
    if (c.bundle) {
      const b = cleanCopyBundle(c.bundle);
      if (b) c.bundle = b;
      else delete c.bundle;
    }
    return c;
  } catch {
    return null;
  }
}

/* ---------- dates (Toronto) ---------- */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDate = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Today in Toronto, YYYY-MM-DD. */
export function torontoToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "November 14, 2026". */
export function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
}

/** A quote is good for 30 days unless staff choose otherwise (Albert, 2026-10-15). */
export const VALID_DAYS = 30;

/* ---------- what the customer link shows ---------- */

/**
 * What a customer opening the link should see, from the version's status today.
 * A version that was never sent is not shown at all, even if it has a token: a send that
 * failed half way must not leave a working link behind.
 */
export type CopyState = "open" | "expired" | "accepted" | "closed" | "replaced" | "hidden";

export function copyState(status: string | null, validUntil: string | null, today: string): CopyState {
  switch (status) {
    case "Sent":
      return validUntil && today > validUntil ? "expired" : "open";
    case "Accepted":
    case "Won":
      return "accepted";
    case "Lost":
    case "Expired":
      return "closed";
    case "Superseded":
      return "replaced";
    default:
      return "hidden";
  }
}

/** The PDF's file name, which is also the end of its link: GHL names the email attachment from it. */
export function pdfName(copy: Pick<CustomerCopy, "quoteNumber" | "version">): string {
  const q = copy.quoteNumber.replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "Quote";
  return `Titan-Flooring-Quote-${q}${copy.version !== null ? `-v${copy.version}` : ""}.pdf`;
}

/** The stamped accepted PDF's name (2026-10-27), served beside the quote's own on the same link. */
export const acceptedPdfName = (copy: Pick<CustomerCopy, "quoteNumber" | "version">) => pdfName(copy).replace(/\.pdf$/, "-accepted.pdf");
