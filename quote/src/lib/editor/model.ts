/**
 * The editor's data and every change it can make, as pure functions. No React, no I/O:
 * the screen calls these, and tests/editor.test.ts proves them. Money is still computed
 * only by src/lib/calc.ts, from the same LineInput fields Airtable stores.
 */
import { HST_RATE, lineTotal, optionHst, optionTotals, PRIVATE_SECTION, round2, sectionOf, SECTIONS, type LineInput } from "@/lib/calc";
import { ACCEPTED_LINE, acceptedLabel, CONTRACTOR_LINE, contractorAmount, DISCOUNTS_SECTION, grossOf, isAcceptedLine, isAdjustmentLine, isContractorLine, isDiscountLine, PRICE_ADJUSTMENT, priceAtMargin, priceAtTotalDiscount } from "@/lib/pricing/discounts";
import type { PaymentSchedule } from "@/lib/pricing/schedule";
import { renameBundle, type BundleDiscount } from "@/lib/pricing/bundle";
import { levelApplies, levelOf, levelPrice, type ServiceLevel } from "@/lib/pricing/service";
import { partKey } from "@/lib/quotes/scope";
import { STAIR_UNITS } from "./stairGroups";
import type { Bought, ChangeKind } from "@/lib/costs/kinds";
import type { MaterialRow, Part, Quote, QuoteLine, RateRow, Scope, StairRow } from "@/lib/quotes/types";

export type Section = (typeof SECTIONS)[number] | "Unsorted";

export type EditorLine = LineInput & {
  id: string;
  sourceKind: "rate" | "stair" | "product" | "profile" | "manual";
  sourceId: string | null;
  labourType: string | null;
  spec: string | null;
  description: string;
  contractor: string | null;
  /**
   * A person picked for this Rate Card line who has no row for the work yet (2026-11-28): `contractor` reads the same,
   * `sourceId` stays the row it was on. The save makes their Titan Team row and a copy of that row for them, then points
   * the line at it and drops this. See src/lib/catalog/contractorCopy.ts.
   */
  newContractor?: string;
  /** The Install Material picked for a Rate Card line (2026-10-16); null/absent = none. See `rateSnap`. */
  materialId?: string | null;
  /**
   * The glue's price and cost per unit as typed (2026-11-06: method and glue each adjustable). Present only when typed;
   * Unit Price / Cost Override then hold method + glue. Quote Lines → Material Unit Price / Cost. See `materialSplit()`.
   */
  materialPrice?: number;
  materialCost?: number;
  /** The Stair Item's Category (2026-10-28), for grouping the Stairs section; display only, never saved. */
  stairCategory?: string | null;
  area: string;
  uom: string | null;
  clientNote: string;
  /** The flooring line of an option offered in several floorings (2026-11-26); absent = an ordinary line. */
  choiceLine?: true;
  /**
   * Install Link (Albert, 2026-11-30): a key an Install line and the Materials lines tied to it share. The install's
   * square feet flow to its materials, a material's type must fit it, and each linked flooring with choices is its own
   * group of choices. Absent = none. See src/lib/editor/links.ts.
   */
  link?: string;
  /**
   * Glue By Width (Albert, 2026-11-30): this install was moved from Nail down to Nail + Glue Assist by the app because
   * its flooring is 7 in or wider; it moves back with a narrower flooring. A method picked by hand never carries it.
   */
  glueByWidth?: true;
  /**
   * Choice Key (Albert, 2026-11-30): which flooring a flooring-choice line is, the same on that flooring in every
   * combination. Two lines from one standard material at two prices are two floorings (two SKUs). Absent = worked out
   * from the line (choices made before then). See `altKey()` in choices.ts.
   */
  choiceKey?: string;
  /**
   * Box Size (sf) typed on this line (Albert, 2026-12-01: "a tiny, tiny little edit, which is to adjust square foot per
   * box"), when the catalogue's is wrong; absent = the catalogue's. See `roundToBoxes()`.
   */
  boxSf?: number;
  /** Change Kind (Albert, 2026-12-02): what a +C/O line is; absent = not from a +C/O. See src/lib/costs/kinds.ts. */
  changeKind?: ChangeKind;
  /** Bought (Albert, 2026-12-02): Stock or Outside set by hand on a material; absent = the rule. See src/lib/costs/external.ts. */
  bought?: Bought;
  /**
   * Note / source for a typed line's cost (Albert, 2026-12-06: "a 'note / source' line for staff that will be source or
   * the cost of the item they are quoting. Internal only"). Staff only; never in a customer copy. Absent = none.
   */
  costSource?: string;
  /**
   * Installer note (Albert, 2026-12-10; vault `05_decisions/2026-12-10-special-instructions-capture-then-review`): what
   * the installer must know about this line, written while drafting. Staff only; never in a customer copy. Copied
   * forward with the line. After acceptance the Instructions tab shows it pre-filled. Absent = none.
   */
  installerNote?: string;
};

export type EditorOption = {
  id: string;
  name: string;
  description: string;
  recommended: boolean;
  /** Standard when absent (older drafts and options saved before 2026-10-16). See src/lib/pricing/service.ts. */
  serviceLevel?: ServiceLevel;
  /** The contractor picked for the whole option (a Rate Card Contractor name); null or absent = none. See setCrew. */
  crew?: string | null;
  /** What the customer sees in place of the Private section's lines (2026-10-22); null or absent = "Additional work". */
  privateLabel?: string | null;
  /** Flooring or Stairs (2026-10-28); null or absent = worked out from the lines. See src/lib/quotes/scope.ts. */
  scope?: Scope | null;
  /** The part of the home (2026-10-30); absent = the scope stands for it. Absent rather than null, so older drafts keep their fingerprint. */
  part?: Part;
  /** Kept on the quote, left off what the customer is sent (2026-10-30); absent = offered. */
  notOffered?: true;
  /** This option's own HST (2026-11-04); absent = the version's Show HST. Absent rather than null, so older drafts keep their fingerprint. */
  showHst?: boolean;
  /** The square feet OK'd outside the 10-15% band (2026-11-06), "install/material"; absent = none. See sqftCheck.ts. */
  sqftOk?: string;
  /**
   * This option's own payment schedule (Albert, 2026-11-26: it "should always stay with that option and not change the
   * others"); absent = the version's `schedule` (a version saved before then), else automatic for this option alone.
   * Absent rather than null, so older drafts keep their fingerprint.
   */
  schedule?: PaymentSchedule;
  /**
   * Flooring choices (Albert, 2026-11-26: "multiple flooring options for a particular project that doesn't change the
   * labor items"): options sharing this key are one option offered in several floorings. The first of them is the
   * one shown first; it holds the shared lines and every other one follows it (`syncChoices()`). Absent = none.
   */
  choiceGroup?: string;
  lines: EditorLine[];
};

export type EditorQuote = {
  /** Airtable record id of the quote being edited; null for a new quote. */
  quoteRecordId: string | null;
  /**
   * Customer and site are shown, never edited, here: GHL owns them (Albert, 2026-10-13/14).
   * They come from the quote each time the editor opens; see `withCustomerFrom`.
   */
  customerName: string;
  siteAddress: string;
  siteCity: string;
  ghlContactId: string | null;
  ghlOpportunityId: string | null;
  addressStatus: string | null;
  projectNumber: string | null;
  notionProjectUrl: string | null;
  discountRate: number;
  showHst: boolean;
  /** Why the discount was given, in the customer's words (2026-10-22); prints beside the Discount row. */
  discountReason?: string | null;
  /** Itemised pricing for the customer (2026-10-22). False or absent = lump sum, the default: one price, no line prices. */
  itemised?: boolean;
  /** The payment schedule (2026-10-27); null or absent = 35 / 35 / balance. See src/lib/pricing/schedule.ts. */
  schedule?: PaymentSchedule | null;
  /** The combined schedule (2026-11-26): for two or more options accepted together; null or absent = automatic on them. */
  combined?: PaymentSchedule | null;
  /** The bundle discount (2026-11-30): dollars off two or more Parts taken together; null or absent = none. */
  bundle?: BundleDiscount | null;
  options: EditorOption[];
};

/**
 * One contractor's Rate Card row. `rate` and `cost` are labour only; `material` is set when the row
 * names a group and a default material that is priced, and the line adds the chosen one on top.
 */
export type CardContractor = {
  name: string;
  rate: number;
  cost: number;
  recordId: string;
  material: { default: PricedMaterial; choices: PricedMaterial[] } | null;
};
export type PricedMaterial = MaterialRow & { cost: number; price: number };

/** Everything the picker can add: one entry per labour type + spec (contractors inside), or one stair item. */
export type CardEntry =
  | {
      kind: "rate";
      key: string;
      labourType: string;
      spec: string;
      uom: string | null;
      minCharge: number | null;
      defaultWaste: number | null;
      contractors: CardContractor[];
      /** Rate Card → Customer Wording (2026-11-06): the first of its rows that has one; null = "Labor Type | Specification". */
      wording?: string | null;
    }
  | { kind: "stair"; key: string; name: string; size: string | null; category: string | null; rate: number; cost: number | null; recordId: string; unit?: string | null };

/** Which Rate Card labour types belong under each section, best match first. */
export const SECTION_LABOUR: Record<string, string[]> = {
  Install: ["Install", "Refinish", "Sand", "Paint"],
  Moulding: ["Moulding", "Install", "Paint"],
  Stairs: [],
  Removal: ["Remove"],
  Disposal: ["Disposal"],
  Prep: ["Install"],
  Materials: ["Material"],
  Delivery: ["Delivery"],
  Other: ["Other"],
};

/**
 * Moulding work (Albert, 2026-11-06): baseboards, shoe mould, casing, quarter round and transitions (T-mouldings,
 * reducers), and their paint, read from the Rate Card row's specification. Stair nosings stay with the install.
 */
export const isMouldingWork = (spec: string | null | undefined) => !!spec && /baseboard|shoe ?mou?ld|casing|quarter|t-?mould|\btm\b|reducer/i.test(spec);

/**
 * A Rate Card row that belongs under Moulding: Labor Type **Moulding** (the Rate Card's own choice, set on its 22
 * moulding rows by 2026-11-07, nosings included), or Install / Paint work whose specification reads as moulding.
 */
export const isMouldingRow = (labourType: string | null | undefined, spec: string | null | undefined) => labourType === "Moulding" || isMouldingWork(spec);

/** Quote Lines.Line Type for a section (Airtable's own select values). */
export const LINE_TYPE: Record<string, string> = {
  Install: "Install",
  Moulding: "Install",
  Removal: "Removal",
  Disposal: "Disposal",
  Prep: "Other",
  Materials: "Material",
  Delivery: "Delivery",
  Other: "Other",
  Private: "Other",
  Discounts: "Other",
  Exclusions: "Note",
  Stairs: "Stairs",
};

/** A typed line's unit choices; the four stair units (2026-11-04) come last. Quote Lines → UOM must offer each. */
export const UOMS = ["sqft", "linear ft", "each", "piece", "hour", "roll", "flat", ...STAIR_UNITS] as const;

let counter = 0;
/** Local ids for new options and lines; Airtable assigns real ones on save. */
export function newId(prefix: "opt" | "line"): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}`;
}

// ---------- catalogue ----------

const priced = (m: MaterialRow): m is PricedMaterial => m.price !== null && m.cost !== null;

/** A row's swappable material, or null when it has none or it isn't fully set up in Airtable. */
function materialFor(r: RateRow, materials: MaterialRow[]): CardContractor["material"] {
  if (!r.materialGroup || !r.defaultMaterialId) return null;
  // Cheapest first; "Provided by Client" (a $0 row, 2026-11-06) last, after every glue.
  const client = (m: MaterialRow) => (/provided by client/i.test(m.name) ? 1 : 0);
  const choices = materials.filter((m): m is PricedMaterial => m.group === r.materialGroup && priced(m)).sort((a, b) => client(a) - client(b) || a.price - b.price || a.name.localeCompare(b.name));
  const def = choices.find((m) => m.id === r.defaultMaterialId);
  if (!def) return null;
  return { default: def, choices };
}

export function buildCatalogue(rates: RateRow[], stairs: StairRow[], materials: MaterialRow[] = []): CardEntry[] {
  const byKey = new Map<string, Extract<CardEntry, { kind: "rate" }>>();
  for (const r of rates) {
    const key = `${r.labourType}|${r.spec}`;
    const e = byKey.get(key) ?? {
      kind: "rate" as const,
      key,
      labourType: r.labourType,
      spec: r.spec,
      uom: r.uom,
      minCharge: r.minCharge,
      defaultWaste: r.defaultWaste,
      contractors: [],
      wording: null as string | null,
    };
    if (!e.wording && r.wording) e.wording = r.wording;
    e.contractors.push({ name: r.contractor, rate: r.rate, cost: r.cost, recordId: r.id, material: materialFor(r, materials) });
    byKey.set(key, e);
  }
  const entries: CardEntry[] = [...byKey.values()];
  for (const e of entries) if (e.kind === "rate") e.contractors.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  for (const s of stairs)
    entries.push({ kind: "stair", key: `stair|${s.id}`, name: s.name, size: s.size, category: s.category, rate: s.rate, cost: s.cost, recordId: s.id, unit: s.unit ?? null });
  return entries;
}

export const entryLabel = (e: CardEntry) =>
  e.kind === "rate" ? `${e.labourType} | ${e.spec}` : `${e.name}${e.size ? ` (${e.size})` : ""}`;

/**
 * The words a line carries for this work, on staff screens and everything the customer gets (Albert, 2026-11-06:
 * "draft the wordings, use everywhere"): the Rate Card row's Customer Wording, else the row's own name.
 */
export const entryWords = (e: CardEntry) => (e.kind === "rate" && e.wording ? e.wording : entryLabel(e));
/** A glue's words: Install Materials → Customer Wording, else its Name. */
export const materialWords = (m: Pick<MaterialRow, "name" | "wording">) => m.wording || m.name;
/** What a material is called after the work on a line: "Glue" for a glue group, else "Material". */
export const materialKind = (group: string | null | undefined) => (group && /glue/i.test(group) ? "Glue" : "Material");
/** The line's words for its material: " · Glue: Silane, Bona R850T or equivalent". */
export const materialPart = (group: string | null | undefined, words: string) => ` · ${materialKind(group)}: ${words}`;

/** The installer new work goes to when he has a rate for it (Albert, 2026-12-01: "put the installer default if Roy is an option"). */
export const DEFAULT_INSTALLER = "Roy";

/**
 * Who new work goes to when nobody is picked: Roy when he has a row for it (2026-12-01), else the cheapest (the card lists
 * them cheapest first). An option's crew or a contractor picked on the line still comes first, where each caller looks.
 */
export const bestContractor = (e: Extract<CardEntry, { kind: "rate" }>) => {
  // Disposal goes to John (APS) when he has the row (Albert, 2026-12-01: "The disposal can be defaulted to John AP").
  const first = (n: string) => n.trim().toLowerCase().split(/[\s-]+/)[0];
  const want = e.labourType.trim().toLowerCase() === "disposal" ? DEFAULT_DISPOSAL : DEFAULT_INSTALLER;
  return e.contractors.find((c) => first(c.name) === want.toLowerCase()) ?? e.contractors[0];
};
/** The bin company disposal goes to when it has a row (2026-12-01): John, of APS. */
export const DEFAULT_DISPOSAL = "John";

/**
 * Picker search: every word must appear. A section shows only its own work (Albert, 2026-10-27:
 * Install, Stairs, Removal… each open on their own options, not the whole card); `all` searches the
 * whole Rate Card, the section's own work still first. A section with no labour types of its own
 * (Private) always shows the whole card. Stair Items are offered in the Stairs section only (Albert,
 * 2026-10-18), never under flooring work, even with `all`.
 */
export function searchCatalogue(entries: CardEntry[], query: string, section: string, limit = 40, all = false): CardEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const preferred = SECTION_LABOUR[section];
  // Moulding (2026-11-06) is the Rate Card's Moulding rows, and Install / Paint work on a moulding row; Install keeps the rest.
  const moulding = (e: CardEntry) => e.kind === "rate" && isMouldingRow(e.labourType, e.spec);
  const belongs = (e: CardEntry) =>
    e.kind === "stair" ? section === "Stairs" : (preferred ?? []).includes(e.labourType) && (section === "Moulding" ? moulding(e) : section === "Install" ? !moulding(e) : true);
  const filtered = !all && preferred !== undefined;
  const rank = (e: CardEntry) => (belongs(e) ? 0 : 1);
  return entries
    .filter((e) => e.kind !== "stair" || section === "Stairs")
    .filter((e) => !filtered || belongs(e))
    .filter((e) => {
      const hay = `${entryLabel(e)} ${e.kind === "rate" ? (e.wording ?? "") : ""}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => rank(a) - rank(b) || entryLabel(a).localeCompare(entryLabel(b)))
    .slice(0, limit);
}

/**
 * Waste is a materials thing (Albert, 2026-10-27): only a Materials line offers it. A line elsewhere
 * that already carries waste (saved before then) keeps its box so it can be seen and cleared.
 */
export const showsWaste = (l: Pick<EditorLine, "section" | "waste">) => sectionOf(l) === "Materials" || (l.waste ?? 0) !== 0;

/**
 * The material's math, shown on the line (Albert, 2026-11-06: "the math is visibly shown. (sf typed + wastage % =
 * actual sqft). Total is not editable. only the sf typed and wastage is"): the quantity typed, the waste as a whole
 * percent, and what is ordered, Qty × (1 + Waste) as `calc.ts` prices it, to two decimals. Null with no quantity.
 */
export function wasteMath(l: Pick<EditorLine, "qty" | "waste">): { typed: number; pct: number; actual: number } | null {
  if (l.qty === null || !Number.isFinite(l.qty)) return null;
  const waste = l.waste ?? 0;
  return { typed: l.qty, pct: Math.round(waste * 1000) / 10, actual: Math.round(l.qty * (1 + waste) * 100) / 100 };
}

/**
 * Whole boxes (Albert, 2026-11-17: "a button calculator to help 'adjust' the quantity to match the desired types sf so
 * that it becomes equal number of boxes"). What the line orders, Qty x (1 + Waste), in boxes of `boxSf`; and the
 * quantity that orders the next whole box up with the same waste, rounded up to the cent so it is never short.
 * `whole` = already a whole number of boxes. Null without a quantity or a box size.
 */
export function fullBoxes(l: Pick<EditorLine, "qty" | "waste">, boxSf: number | null | undefined): { boxes: number; up: number; qty: number; whole: boolean } | null {
  const m = wasteMath(l);
  if (!m || !boxSf || boxSf <= 0 || m.actual <= 0) return null;
  const exact = m.actual / boxSf;
  const near = Math.round(exact);
  if (near > 0 && Math.abs(m.actual - near * boxSf) < 0.02) return { boxes: near, up: near, qty: m.typed, whole: true };
  const up = Math.ceil(exact);
  return { boxes: Math.round(exact * 100) / 100, up, qty: qtyForBoxes(up, boxSf, l.waste), whole: false };
}

/** The quantity that orders exactly `boxes` boxes of `boxSf` with this waste, rounded up to the cent so it is never short. */
function qtyForBoxes(boxes: number, boxSf: number, waste: number | null): number {
  return Math.ceil(Math.round(((boxes * boxSf) / (1 + (waste ?? 0))) * 1e6) / 1e4) / 100;
}

/**
 * One box more or one box less (Albert, 2026-12-11: "give me the option to increase or decrease the number of boxes that
 * is finalized by one box"): the quantity that orders the next whole box count up or down from what the line orders now,
 * its waste kept as typed. Null without a quantity or box size, or when one box less would leave none.
 */
export function stepBoxes(l: Pick<EditorLine, "qty" | "waste">, boxSf: number | null | undefined, dir: 1 | -1): number | null {
  const fb = fullBoxes(l, boxSf);
  if (!fb || !boxSf) return null;
  const exact = fb.whole ? fb.boxes : (wasteMath(l)?.actual ?? 0) / boxSf;
  const target = fb.whole ? fb.boxes + dir : dir > 0 ? Math.floor(exact) + 1 : Math.ceil(exact) - 1;
  return target >= 1 ? qtyForBoxes(target, boxSf, l.waste) : null;
}

/** A line's square feet per box: its own typed figure (2026-12-01), else its catalogue product's; null = none. */
export function boxOf(l: Pick<EditorLine, "sourceKind" | "sourceId" | "boxSf">, catalogue: Readonly<Record<string, number | null | undefined>>): number | null {
  if (l.boxSf && l.boxSf > 0) return l.boxSf;
  const b = l.sourceKind === "product" && l.sourceId ? catalogue[l.sourceId] : null;
  return b && b > 0 ? b : null;
}

/**
 * Whole boxes, always (Albert, 2026-12-01: "a standard rule that the boxes always round up to the nearest box if there's a
 * square foot per box"): every line with a box size whose square feet, waste, product or box size changed since `prev`
 * (or that is new) is put on the quantity that orders the next whole box up (`fullBoxes()`); its waste stays as typed.
 * Lines not touched keep their figures, so an older draft never moves by itself.
 */
export function roundToBoxes(prev: EditorQuote, next: EditorQuote, catalogue: Readonly<Record<string, number | null | undefined>>): EditorQuote {
  const before = new Map(prev.options.flatMap((o) => o.lines.map((l) => [`${o.id}|${l.id}`, l] as const)));
  let changed = false;
  const options = next.options.map((o) => {
    let touched = false;
    const lines = o.lines.map((l) => {
      if (sectionOf(l) !== "Materials") return l;
      const box = boxOf(l, catalogue);
      if (!box) return l;
      const was = before.get(`${o.id}|${l.id}`);
      if (was && was.qty === l.qty && was.waste === l.waste && was.sourceId === l.sourceId && was.boxSf === l.boxSf) return l;
      const fb = fullBoxes(l, box);
      if (!fb || fb.whole) return l;
      touched = true;
      return { ...l, qty: fb.qty };
    });
    if (!touched) return o;
    changed = true;
    return { ...o, lines };
  });
  return changed ? { ...next, options } : next;
}

// ---------- building lines ----------

function baseLine(section: string): Omit<EditorLine, "description" | "sourceKind"> {
  return {
    id: newId("line"),
    sourceId: null,
    labourType: null,
    spec: null,
    contractor: null,
    area: "",
    uom: null,
    clientNote: "",
    lineType: LINE_TYPE[section] ?? "Other",
    section,
    include: true,
    qty: null,
    waste: null,
    unitPrice: null,
    unitPriceSnap: null,
    unitCostSnap: null,
    costOverride: null,
    manualCost: null,
    minChargeSnap: null,
    hasSource: false,
  };
}

// ---------- material (2026-10-16) ----------
//
// A Rate Card row can name a Material Group and a Default Material. On a line the material can be
// swapped for any other in the group: one line for the customer, named with its material. The
// row's Titan Rate and Total Cost are labour only (2026-10-28: the 2026-10-16 reading, that they
// already included the default material, left a glue-down line priced as labour alone), so the
// line = the row (at the service level, so Premium marks up labour only) + the chosen material.

type RateEntry = Extract<CardEntry, { kind: "rate" }>;

/** A Rate Card line's card price and cost for one contractor, material and service level. */
export function rateSnap(entry: RateEntry, c: CardContractor, materialId: string | null | undefined, level: ServiceLevel) {
  const applies = levelApplies({ sourceKind: "rate", labourType: entry.labourType });
  const m = c.material;
  // Never a default (Albert, 2026-11-06): a row's material is the one picked, and with none picked (or one not in
  // its group) the line is the labour alone until someone picks, flagged and stopping a send.
  const chosen = m ? (m.choices.find((x) => x.id === materialId) ?? null) : null;
  if (!m || !chosen) return { price: levelPrice(c.rate, level, applies), cost: c.cost, material: null };
  return {
    price: round2(levelPrice(c.rate, level, applies) + chosen.price),
    cost: round2(c.cost + chosen.cost),
    material: chosen,
  };
}

/** The wording of a Rate Card line: the work, then the material when it has one. */
export const rateWording = (entry: RateEntry, material: MaterialRow | null) => `${entryWords(entry)}${material ? materialPart(material.group, materialWords(material)) : ""}`;

/** Re-price a Rate Card line from the card for a contractor and material. Typed overrides stay as typed. */
function snapLine(line: EditorLine, entry: RateEntry, c: CardContractor, materialId: string | null | undefined, level: ServiceLevel): EditorLine {
  const s = rateSnap(entry, c, materialId, level);
  const material = s.material?.id ?? null;
  const { newContractor: _new, ...l } = line;
  void _new;
  return {
    ...l,
    contractor: c.name,
    sourceId: c.recordId,
    unitPriceSnap: s.price,
    unitCostSnap: s.cost,
    materialId: material,
    ...(material !== (l.materialId ?? null) ? { description: rateWording(entry, s.material) } : {}),
  };
}

/** The materials a line can be swapped between (empty when it has no choice), and the one it has. */
export function materialChoices(l: EditorLine, entries: CardEntry[]): { choices: PricedMaterial[]; current: PricedMaterial | null; base: PricedMaterial | null; missing: boolean } {
  const e = entryFor(l, entries);
  const c = e && e.kind === "rate" ? e.contractors.find((x) => x.name === l.contractor) : undefined;
  const m = c?.material;
  if (!m) return { choices: [], current: null, base: null, missing: false };
  // `missing`: the row takes a material and none is picked (2026-11-06, never a default).
  const current = m.choices.find((x) => x.id === l.materialId) ?? null;
  return { choices: m.choices, current, base: m.default, missing: current === null };
}

/** Swap a line's material: price and cost follow the card; a typed price or cost stays as typed. */
export function setMaterial(q: EditorQuote, optionId: string, lineId: string, materialId: string, entries: CardEntry[]): EditorQuote {
  const level = levelOf(q.options.find((o) => o.id === optionId) ?? {});
  return mapLine(q, optionId, lineId, (l) => {
    const e = entryFor(l, entries);
    if (!e || e.kind !== "rate") return l;
    const c = e.contractors.find((x) => x.name === l.contractor);
    if (!c?.material?.choices.some((m) => m.id === materialId)) return l;
    // A glue typed on the line was for the old glue (2026-11-06): the new one comes in at its card figure and a typed
    // method stays. A line typed whole, from before the split, keeps its typed figures as before.
    if (l.materialPrice === undefined && l.materialCost === undefined) return snapLine(l, e, c, materialId, level);
    const before = materialSplit(l, entries, level);
    const next = snapLine(l, e, c, materialId, level);
    const after = materialSplit({ ...next, unitPrice: null, costOverride: null, materialPrice: undefined, materialCost: undefined }, entries, level);
    if (!before || !after) return next;
    const out: EditorLine = {
      ...next,
      unitPrice: before.methodPrice === null ? null : round2(before.methodPrice + after.cardPrice),
      costOverride: before.methodCost === null ? null : round2(before.methodCost + after.cardCost),
      ...(before.methodPrice !== null ? { materialPrice: after.cardPrice } : {}),
      ...(before.methodCost !== null ? { materialCost: after.cardCost } : {}),
    };
    if (before.methodPrice === null) delete out.materialPrice;
    if (before.methodCost === null) delete out.materialCost;
    return out;
  });
}

/**
 * The material's share of a line's unit price and cost (2026-10-28: "put the unit cost and unit price
 * for the material so that they are also editable"). Labour is the card row at the option's level;
 * the material is what the line charges on top of it, so a typed material price is stored as the
 * line's own Unit Price (labour + material) and Airtable needs no new field. `price` / `cost` are
 * null while the line follows the card; `cardPrice` / `cardCost` are the picked material's own.
 */
export function materialSplit(l: EditorLine, entries: CardEntry[], level: ServiceLevel) {
  const e = entryFor(l, entries);
  if (!e || e.kind !== "rate") return null;
  const c = e.contractors.find((x) => x.name === l.contractor);
  if (!c?.material) return null;
  const s = rateSnap(e, c, l.materialId, level);
  // No glue picked yet (2026-11-06): nothing of the line is material, so there is no split to show.
  if (!s.material) return null;
  const chosen = s.material;
  const labourPrice = round2(s.price - chosen.price);
  const labourCost = round2(s.cost - chosen.cost);
  // Method and glue each adjustable, the unit their sum (Albert, 2026-11-06). The line's Unit Price / Cost Override
  // always hold method + glue; Material Unit Price / Cost hold the glue as typed, so the method is the rest. A line
  // typed before those existed has no material figure: the method is the card's and the glue whatever is left.
  const side = (unit: number | null, mat: number | null | undefined, cardLabour: number, cardMat: number) => {
    if (mat !== null && mat !== undefined) {
      const method = unit === null ? cardLabour : round2(unit - mat);
      return { material: mat, method: method === cardLabour ? null : method, unit: round2(method + mat) };
    }
    if (unit !== null) return { material: round2(unit - cardLabour), method: null, unit };
    return { material: null, method: null, unit: round2(cardLabour + cardMat) };
  };
  const p = side(l.unitPrice, l.materialPrice, labourPrice, chosen.price);
  const k = side(l.costOverride, l.materialCost, labourCost, chosen.cost);
  return {
    labourPrice,
    labourCost,
    cardPrice: chosen.price,
    cardCost: chosen.cost,
    /** The glue's price and cost as typed (null = the card's). */
    price: p.material,
    cost: k.material,
    /** The method's price and cost as typed (null = the card's, at the option's level). */
    methodPrice: p.method,
    methodCost: k.method,
    /** What the line charges and costs per unit: method + glue. */
    unitPrice: p.unit,
    unitCost: k.unit,
  };
}

/**
 * Type the glue's or the method's price or cost on a line (2026-10-28; the method since 2026-11-06). The line's unit
 * price or cost becomes method + glue, and the glue as typed is kept beside it. Null puts that part back to the card;
 * with both parts on the card the line has no override at all.
 */
export function setMaterialFigures(
  q: EditorQuote,
  optionId: string,
  lineId: string,
  patch: { price?: number | null; cost?: number | null; methodPrice?: number | null; methodCost?: number | null },
  entries: CardEntry[],
): EditorQuote {
  const level = levelOf(q.options.find((o) => o.id === optionId) ?? {});
  return mapLine(q, optionId, lineId, (l) => {
    const m = materialSplit(l, entries, level);
    if (!m) return l;
    const next: EditorLine = { ...l };
    const put = (methodIn: number | null | undefined, matIn: number | null | undefined, cur: { method: number | null; mat: number | null }, card: { method: number; mat: number }) => {
      const method = methodIn === undefined ? (cur.method ?? card.method) : (methodIn ?? card.method);
      const mat = matIn === undefined ? (cur.mat ?? card.mat) : (matIn ?? card.mat);
      return method === card.method && mat === card.mat ? null : { unit: round2(method + mat), mat };
    };
    if (patch.price !== undefined || patch.methodPrice !== undefined) {
      const r = put(patch.methodPrice, patch.price, { method: m.methodPrice, mat: m.price }, { method: m.labourPrice, mat: m.cardPrice });
      next.unitPrice = r ? r.unit : null;
      if (r) next.materialPrice = r.mat;
      else delete next.materialPrice;
    }
    if (patch.cost !== undefined || patch.methodCost !== undefined) {
      const r = put(patch.methodCost, patch.cost, { method: m.methodCost, mat: m.cost }, { method: m.labourCost, mat: m.cardCost });
      next.costOverride = r ? r.unit : null;
      if (r) next.materialCost = r.mat;
      else delete next.materialCost;
    }
    return next;
  });
}

/**
 * A Stair Item charged once per staircase starts at quantity 1 (Albert, 2026-11-04: "Stringers painting white should
 * auto 1"). Read from the item's name, "(per staircase)", which the three stringer items (paint white, oak skin, sand
 * and stain) carry; staff can still change it. The builder and the site sheet set their own quantity. Since
 * 2026-11-06 every new line starts at 1 (`NEW_QTY`), so this only names the per-staircase items.
 */
export const perStaircase = (name: string) => /\(\s*per\s+staircase\s*\)/i.test(name);

/**
 * Every line picked or typed in starts at quantity 1 (Albert, 2026-11-06: "All items always start off with value of 1
 * (for everything) unless otherwise edited or entered by another part of the system (aka preliminary quote)"). The
 * quick form, the builder and the site sheets set their own quantity on the line they make; text-only rows keep none.
 */
export const NEW_QTY = 1;

/**
 * A line priced from the card, at the option's service level (Premium adds to labour only). `materialId` picks the
 * row's material (the waterfall's glue, 2026-11-06); absent, or not in the row's group, none is picked: the labour
 * alone, flagged until someone picks (never a default, 2026-11-06).
 */
export function lineFromEntry(entry: CardEntry, section: string, contractorName?: string, level: ServiceLevel = "Standard", materialId: string | null = null): EditorLine {
  if (entry.kind === "stair") {
    return {
      ...baseLine(section),
      sourceKind: "stair",
      sourceId: entry.recordId,
      stairCategory: entry.category,
      description: entryLabel(entry),
      // The Stair Item's own Unit (2026-11-04): steps, sets, ft, pcs, or none for the number alone.
      uom: entry.unit ?? null,
      qty: NEW_QTY,
      unitPriceSnap: levelPrice(entry.rate, level, true),
      unitCostSnap: entry.cost,
      hasSource: true,
    };
  }
  const c = entry.contractors.find((x) => x.name === contractorName) ?? bestContractor(entry);
  const s = rateSnap(entry, c, materialId, level);
  return {
    ...baseLine(section),
    sourceKind: "rate",
    sourceId: c.recordId,
    labourType: entry.labourType,
    spec: entry.spec,
    description: rateWording(entry, s.material),
    contractor: c.name,
    materialId: s.material?.id ?? null,
    uom: entry.uom,
    // Starts at one (2026-11-04 for a flat row, 2026-11-06 for everything); staff type the amount over it.
    qty: NEW_QTY,
    // Waste only in Materials (2026-10-27; see showsWaste). The row's own Default Waste when it has one, else the
    // quick form's rule (2026-11-20): 10%, 15% for herringbone or tile; none on a flat-priced row.
    waste: section === "Materials" ? entry.defaultWaste ?? (entry.uom === "flat" ? null : productWaste(`${entry.spec} ${rateWording(entry, s.material)}`)) : null,
    unitPriceSnap: s.price,
    unitCostSnap: s.cost,
    minChargeSnap: entry.minCharge,
    hasSource: true,
  };
}

/** A catalogue product as the editor's Materials search finds it (2026-11-17): SKU, name, retail price and cost. */
export type CatalogueProduct = {
  recordId: string;
  sku: string;
  name: string;
  rate: number;
  cost: number | null;
  boxSf?: number | null;
  /** Catalogue Category, Width (in) and Install profile (2026-11-30), for the install-fit check and the wide-plank glue. */
  category?: string | null;
  widthIn?: number | null;
  profile?: string | null;
};

/** A product's box size for the pickers (2026-11-17): "22.5 sf/box", or "" when the catalogue has none. */
export const boxText = (boxSf: number | null | undefined) => (boxSf && boxSf > 0 ? `${Math.round(boxSf * 100) / 100} sf/box` : "");

/**
 * A Materials line from a catalogue product (Albert, 2026-11-17: "search for a SKU for flooring materials in the edit
 * quote app from the catalogue"). Priced like the quick form's material line: the product's retail price and cost as
 * the card snapshot, per sqft, named "Name (SKU)", starting at 1 with 10% waste (15% for herringbone or tile).
 */
export function productLine(p: CatalogueProduct, section = "Materials"): EditorLine {
  return {
    ...baseLine(section),
    sourceKind: "product",
    sourceId: p.recordId,
    description: `${p.name}${p.sku ? ` (${p.sku})` : ""}`,
    uom: "sqft",
    qty: NEW_QTY,
    waste: section === "Materials" ? productWaste(p.name) : null,
    unitPriceSnap: p.rate,
    unitCostSnap: p.cost,
    hasSource: true,
  };
}

/** Same rule as the quick form's `materialWaste()`: 15% for herringbone or tile, else 10%. */
export const productWaste = (name: string) => (/\bherringbone|\btiles?\b/i.test(name) ? 0.15 : 0.1);

/**
 * Order catalogue hits for a query: an exact SKU first, then a SKU that starts with it, then the rest by name.
 * Pure, so the server and tests agree on it.
 */
export function rankProducts<T extends Pick<CatalogueProduct, "sku" | "name">>(products: T[], query: string): T[] {
  const q = query.trim().toUpperCase();
  const tier = (p: T) => { const s = p.sku.toUpperCase(); return q && s === q ? 0 : q && s.startsWith(q) ? 1 : 2; };
  return [...products].sort((a, b) => tier(a) - tier(b) || a.name.localeCompare(b.name));
}

export function manualLine(section: string, description = ""): EditorLine {
  return { ...baseLine(section), sourceKind: "manual", description, uom: section === "Delivery" ? "flat" : null, qty: section === "Exclusions" ? null : NEW_QTY };
}

export function exclusionLine(text: string): EditorLine {
  return { ...baseLine("Exclusions"), sourceKind: "manual", description: text, lineType: "Note" };
}

/** The card entry a line was priced from, if it still exists. */
export function entryFor(line: EditorLine, entries: CardEntry[]): CardEntry | undefined {
  if (line.sourceKind === "rate" && line.labourType && line.spec) return entries.find((e) => e.key === `${line.labourType}|${line.spec}`);
  if (line.sourceKind === "stair") return entries.find((e) => e.kind === "stair" && e.recordId === line.sourceId);
  return undefined;
}

// ---------- changes ----------

const mapOption = (q: EditorQuote, optionId: string, f: (o: EditorOption) => EditorOption): EditorQuote => ({
  ...q,
  options: q.options.map((o) => (o.id === optionId ? f(o) : o)),
});

const mapLine = (q: EditorQuote, optionId: string, lineId: string, f: (l: EditorLine) => EditorLine): EditorQuote =>
  mapOption(q, optionId, (o) => ({ ...o, lines: o.lines.map((l) => (l.id === lineId ? f(l) : l)) }));

export function addOption(q: EditorQuote, name = `Option ${q.options.length + 1}`): EditorQuote {
  return { ...q, options: [...q.options, { id: newId("opt"), name, description: "", recommended: false, serviceLevel: "Standard", crew: null, lines: [] }] };
}

/**
 * An option built elsewhere (the editor's + From quick form, 2026-10-31) added at the end, with
 * fresh ids so it never shares a line id with the quote it joins.
 */
export function addBuiltOption(q: EditorQuote, built: { name: string; description: string; lines: EditorLine[]; scope?: "Stairs" }): EditorQuote {
  const option: EditorOption = {
    id: newId("opt"),
    name: built.name,
    description: built.description,
    recommended: false,
    serviceLevel: "Standard",
    crew: null,
    // A stairs option from the quick form says so (2026-11-06), as a site-sheet one does.
    ...(built.scope ? { scope: built.scope } : {}),
    lines: built.lines.map((l) => ({ ...l, id: newId("line") })),
  };
  return { ...q, options: [...q.options, option] };
}

/** A full, independent copy: changing the copy never changes the original (no shared lines). */
export function duplicateOption(q: EditorQuote, optionId: string): EditorQuote {
  const src = q.options.find((o) => o.id === optionId);
  if (!src) return q;
  // A copy is an option of its own (2026-11-26): it leaves any flooring choices behind.
  const { choiceGroup: _g, ...rest } = src;
  void _g;
  const copy: EditorOption = {
    ...rest,
    id: newId("opt"),
    name: `${src.name} (copy)`,
    recommended: false,
    lines: src.lines.map(({ choiceLine: _c, choiceKey: _k, ...l }) => (void _c, void _k, { ...l, id: newId("line") })),
  };
  const i = q.options.indexOf(src);
  return { ...q, options: [...q.options.slice(0, i + 1), copy, ...q.options.slice(i + 1)] };
}

export function removeOption(q: EditorQuote, optionId: string): EditorQuote {
  return { ...q, options: q.options.filter((o) => o.id !== optionId) };
}

export function updateOption(
  q: EditorQuote,
  optionId: string,
  patch: Partial<Pick<EditorOption, "name" | "description" | "recommended" | "privateLabel" | "scope">> & { part?: Part | null; notOffered?: boolean },
): EditorQuote {
  let next = mapOption(q, optionId, (o) => {
    const { part, notOffered, ...rest } = patch;
    const out: EditorOption = { ...o, ...rest };
    // Absent, not null or false, when unset: an option saved before these existed keeps its fingerprint.
    if (part !== undefined) {
      if (part) out.part = part;
      else delete out.part;
    }
    if (notOffered !== undefined) {
      if (notOffered) out.notOffered = true;
      else delete out.notOffered;
    }
    return out;
  });
  // One recommended option per Part (2026-10-30; per scope before then): a customer picks one option for each.
  const me = next.options.find((o) => o.id === optionId);
  if (me?.recommended && (patch.recommended || patch.scope !== undefined || patch.part !== undefined)) {
    const key = partKey(me);
    next = { ...next, options: next.options.map((o) => (o.id === optionId || partKey(o) !== key ? o : { ...o, recommended: false })) };
  }
  return next;
}

export function addLine(q: EditorQuote, optionId: string, line: EditorLine): EditorQuote {
  return mapOption(q, optionId, (o) => ({ ...o, lines: [...o.lines, line] }));
}

/** Several lines at once (the stair builder), optionally in place of lines it replaces (a profile's preset line). */
export function addLines(q: EditorQuote, optionId: string, lines: EditorLine[], replacing: string[] = []): EditorQuote {
  const drop = new Set(replacing);
  return mapOption(q, optionId, (o) => ({ ...o, lines: [...o.lines.filter((l) => !drop.has(l.id)), ...lines] }));
}

export function updateLine(q: EditorQuote, optionId: string, lineId: string, patch: Partial<EditorLine>): EditorQuote {
  return mapLine(q, optionId, lineId, (l) => ({ ...l, ...patch }));
}

export function removeLine(q: EditorQuote, optionId: string, lineId: string): EditorQuote {
  return mapOption(q, optionId, (o) => ({ ...o, lines: o.lines.filter((l) => l.id !== lineId) }));
}

/** Switch contractor: the card rate and cost follow the new contractor; any override stays as typed. */
export function setContractor(q: EditorQuote, optionId: string, lineId: string, name: string, entries: CardEntry[]): EditorQuote {
  const level = levelOf(q.options.find((o) => o.id === optionId) ?? {});
  return mapLine(q, optionId, lineId, (l) => {
    const e = entryFor(l, entries);
    if (!e || e.kind !== "rate") return l;
    const c = e.contractors.find((x) => x.name === name);
    if (!c) return l;
    // The material stays when the new contractor's row offers it; otherwise none is picked and the line asks for one (2026-11-06).
    return snapLine(l, e, c, l.materialId, level);
  });
}

/**
 * A person who has no Rate Card row for this line's work takes it (Albert, 2026-11-28: "once it saves it creates the
 * Titan Team Row and Selects in Airtable with the copied rates from the line item"): the line keeps its price, cost and
 * the row it was on, reads as theirs, and the save makes their row. A name already on the card for this work is an
 * ordinary pick instead. Rate Card lines only.
 */
export function setNewContractor(q: EditorQuote, optionId: string, lineId: string, name: string, entries: CardEntry[]): EditorQuote {
  const who = name.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!who) return q;
  return mapLine(q, optionId, lineId, (l) => {
    if (l.sourceKind !== "rate" || !l.sourceId) return l;
    const e = entryFor(l, entries);
    const known = e && e.kind === "rate" ? e.contractors.find((x) => sameCrew(x.name, who)) : undefined;
    if (known && e && e.kind === "rate") return snapLine(l, e, known, l.materialId, levelOf(q.options.find((o) => o.id === optionId) ?? {}));
    return { ...l, contractor: who, newContractor: who };
  });
}

/**
 * Change an option's service level. Every labour line priced from the card is re-priced from the
 * card at the new level (same contractor, cost unchanged). A typed price (override) stays as typed.
 * A line whose card row no longer exists can't be re-priced from the card; it is left as it was and
 * returned in `notRepriced` so the screen can say so.
 */
export function setServiceLevel(
  q: EditorQuote,
  optionId: string,
  level: ServiceLevel,
  entries: CardEntry[],
): { quote: EditorQuote; notRepriced: EditorLine[] } {
  const notRepriced: EditorLine[] = [];
  const repriced = mapOption(q, optionId, (o) => ({
    ...o,
    serviceLevel: level,
    lines: o.lines.map((l) => {
      if (!levelApplies(l)) return l;
      const e = entryFor(l, entries);
      if (e?.kind === "stair") return { ...l, unitPriceSnap: levelPrice(e.rate, level, true) };
      const c = e?.kind === "rate" ? e.contractors.find((x) => x.name === l.contractor) : undefined;
      // A material no longer offered can't be priced from the card either.
      const gone = !c || !e || e.kind !== "rate" || (!!l.materialId && !c.material?.choices.some((m) => m.id === l.materialId));
      if (gone) {
        notRepriced.push(l);
        return l;
      }
      return { ...l, unitPriceSnap: rateSnap(e, c, l.materialId, level).price };
    }),
  }));
  // An accepted price is the master (Albert, 2026-11-04): the slider moves the list price, the price stays.
  return { quote: keepAccepted(q, optionId, settleContractor(repriced)), notRepriced };
}

// ---------- crew ----------
//
// Crew per option (Albert, 2026-10-16): pick one contractor for the whole option and every line
// they have a Rate Card row for moves to them; any single line can still be set by hand. The
// crew sets our cost; the customer's price comes from the card at the option's service level.
//
// A crew is a contractor offered as a choice somewhere on the card (an entry with two or more
// contractors). Work only one contractor is listed for (shared rows) is never changed by picking
// a crew. Nothing here names a contractor: one added to the Rate Card shows up as a crew by itself.

export type Crew = { name: string; covers: number };

/**
 * Whether two contractor names are the same person, case and spacing aside (2026-11-28: the Rate Card's names became the
 * Titan Team names, ROY → Roy, and options already hold the old crew name).
 */
export const sameCrew = (a: string | null | undefined, b: string | null | undefined) => {
  const k = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return k(a) !== "" && k(a) === k(b);
};

/**
 * Work a crew takes (2026-11-28): labour. Disposal and Delivery go to the bin company or driver on the line, so they are
 * never moved by a crew and their contractors are never offered as crews (the bin rows got one row per bin company).
 */
export const crewWork = (e: CardEntry | undefined): boolean => e?.kind === "rate" && !["disposal", "delivery"].includes(e.labourType.trim().toLowerCase());

/** Every crew on the card, the one covering the most work first. */
export function crewsOf(entries: CardEntry[]): Crew[] {
  const covers = new Map<string, number>();
  for (const e of entries)
    if (e.kind === "rate" && crewWork(e) && e.contractors.length > 1) for (const c of e.contractors) covers.set(c.name, (covers.get(c.name) ?? 0) + 1);
  return [...covers].map(([name, n]) => ({ name, covers: n })).sort((a, b) => b.covers - a.covers || a.name.localeCompare(b.name));
}

/**
 * How a line stands against its option's crew:
 * `crew` it is with the crew · `hand` the crew could do it but someone picked another contractor ·
 * `cannot` there is a choice of contractor but the crew has no rate for it (or its card row is
 * gone) · null no crew picked, not a Rate Card line, or work only one contractor does.
 */
export type CrewState = "crew" | "hand" | "cannot" | null;

export function crewState(l: EditorLine, crew: string | null | undefined, entries: CardEntry[]): CrewState {
  if (!crew || l.sourceKind !== "rate") return null;
  if (l.newContractor) return sameCrew(l.newContractor, crew) ? "crew" : "hand";
  const e = entryFor(l, entries);
  if (!e) return "cannot";
  if (e.kind !== "rate" || !crewWork(e)) return null;
  if (!e.contractors.some((c) => sameCrew(c.name, crew))) return e.contractors.length > 1 ? "cannot" : null;
  return sameCrew(l.contractor, crew) ? "crew" : "hand";
}

/**
 * Pick (or clear) an option's crew. Lines the new crew has a card row for move to it, with the
 * card's rate and cost for that crew. Kept as they are, and returned so the screen can say so:
 * lines set to someone else by hand under the old crew (`kept`), and lines the new crew has no
 * rate for (`cannot`). Typed prices and costs (overrides) are never changed. Clearing the crew
 * leaves every line with whoever it has.
 */
export function setCrew(
  q: EditorQuote,
  optionId: string,
  crew: string | null,
  entries: CardEntry[],
  /**
   * A new crew (2026-11-28): work offered by two or more contractors that this person has no row for is given to them
   * anyway, as a copy of the row the line is on (`newContractor`), instead of being left as `cannot`.
   */
  copy = false,
): { quote: EditorQuote; kept: EditorLine[]; cannot: EditorLine[] } {
  const kept: EditorLine[] = [];
  const cannot: EditorLine[] = [];
  const quote = mapOption(q, optionId, (o) => {
    const level = levelOf(o);
    if (!crew) return { ...o, crew: null };
    return {
      ...o,
      crew,
      lines: o.lines.map((l) => {
        if (l.sourceKind !== "rate") return l;
        if (crewState(l, o.crew, entries) === "hand") {
          // Set by hand to someone else under the old crew: it stays. Already the new crew: nothing to say.
          if (!sameCrew(l.contractor, crew)) kept.push(l);
          return l;
        }
        const e = entryFor(l, entries);
        if (!e || e.kind !== "rate") {
          cannot.push(l);
          return l;
        }
        if (!crewWork(e)) return l;
        const c = e.contractors.find((x) => sameCrew(x.name, crew));
        if (!c) {
          if (e.contractors.length > 1 && copy && l.sourceId) return { ...l, contractor: crew, newContractor: crew };
          if (e.contractors.length > 1) cannot.push(l);
          return l;
        }
        return snapLine(l, e, c, l.materialId, level);
      }),
    };
  });
  return { quote, kept, cannot };
}

export type CrewCompare = Crew & { cost: number; profit: number; marginPct: number | null; cannot: number };

/**
 * What the option would cost with each crew, keeping the lines set by hand. For the crew picker:
 * the price only moves where the card itself prices the crews differently.
 */
export function compareCrews(q: EditorQuote, optionId: string, entries: CardEntry[]): CrewCompare[] {
  return crewsOf(entries).map((crew) => {
    const r = setCrew(q, optionId, crew.name, entries);
    const o = r.quote.options.find((x) => x.id === optionId);
    const t = optionTotals(o?.lines ?? [], q.discountRate, optionHst(q, o));
    return { ...crew, cost: t.cost, profit: t.profit, marginPct: t.marginPct, cannot: r.cannot.length };
  });
}

/** "Back to the card": clear both overrides so the line uses the card rate and cost again. */
export function revertLine(q: EditorQuote, optionId: string, lineId: string): EditorQuote {
  return mapLine(q, optionId, lineId, (l) => {
    const next: EditorLine = { ...l, unitPrice: null, costOverride: null };
    delete next.materialPrice;
    delete next.materialCost;
    return next;
  });
}

export function setTerms(q: EditorQuote, patch: Partial<Pick<EditorQuote, "discountRate" | "showHst" | "discountReason" | "itemised">>): EditorQuote {
  return { ...q, ...patch };
}

/**
 * Charge HST on one option only (Albert, 2026-11-04: "ONLY apply for the option it is on. Not to all options"). The
 * other options keep theirs; one never set follows the version's Show HST, as before.
 */
/**
 * OK the material's square feet against the install (Albert, 2026-11-06: "give an option to 'ok' it and re-open the
 * send option"): `key` is the "install/material" figures OK'd (`sqftKey()`); null takes the OK back.
 */
export function setSqftOk(q: EditorQuote, optionId: string, key: string | null): EditorQuote {
  return {
    ...q,
    options: q.options.map((o) => {
      if (o.id !== optionId) return o;
      const next: EditorOption = { ...o };
      if (key) next.sqftOk = key;
      else delete next.sqftOk;
      return next;
    }),
  };
}

/**
 * HST on every material line of an option at once (Albert, 2026-12-01: "HST materials is one section (it's like one line
 * item)"): ticks or clears each line's own box. Other options and lines are untouched.
 */
export function setMaterialsHst(q: EditorQuote, optionId: string, on: boolean): EditorQuote {
  return mapOption(q, optionId, (o) => ({ ...o, lines: o.lines.map((l) => (sectionOf(l) === "Materials" ? { ...l, noHst: !on } : l)) }));
}

export function setOptionHst(q: EditorQuote, optionId: string, on: boolean): EditorQuote {
  return { ...q, options: q.options.map((o) => (o.id === optionId ? { ...o, showHst: on } : o)) };
}

/**
 * Charge HST on every option at once, or on none (Albert, 2026-11-04: "a button that can turn all options on or off",
 * behind a confirmation). Each option is set explicitly, and the version's Show HST follows, so an option added
 * afterwards starts the same way.
 */
export function setAllHst(q: EditorQuote, on: boolean): EditorQuote {
  return { ...q, showHst: on, options: q.options.map((o) => ({ ...o, showHst: on })) };
}

/** The payment schedule (2026-10-27): null puts the version back on 35 / 35 / balance. Checked by scheduleProblems() before a save. */
export function setSchedule(q: EditorQuote, schedule: PaymentSchedule | null): EditorQuote {
  return { ...q, schedule };
}

/**
 * One option's own schedule (Albert, 2026-11-26): null puts it back on automatic for that option. The others never
 * change: a version still on one schedule for every option (saved before then) first hands it to each of its other
 * options as their own, and stops holding one itself.
 */
export function setOptionSchedule(q: EditorQuote, optionId: string, schedule: PaymentSchedule | null): EditorQuote {
  const version = q.schedule ?? null;
  return {
    ...q,
    schedule: null,
    options: q.options.map((o) => {
      if (o.id === optionId) {
        const { schedule: _drop, ...rest } = o;
        void _drop;
        return schedule ? { ...rest, schedule } : rest;
      }
      return o.schedule || !version ? o : { ...o, schedule: version };
    }),
  };
}

/** The combined schedule (2026-11-26): null puts it back on automatic for the options chosen. Changes no option. */
export function setCombinedSchedule(q: EditorQuote, combined: PaymentSchedule | null): EditorQuote {
  return { ...q, combined };
}

/** The bundle discount (2026-11-30): null clears it. Changes no option. */
export function setBundle(q: EditorQuote, bundle: BundleDiscount | null): EditorQuote {
  const { bundle: _old, ...rest } = q;
  void _old;
  return bundle ? { ...rest, bundle } : rest;
}

/**
 * The private line the accepted price adds when it is above the list price (2026-10-22). Known by
 * its words: rename it and it is an ordinary private line the accepted price no longer touches.
 * Defined in src/lib/pricing/discounts.ts since 2026-11-04; re-exported for the screens.
 */
export { PRICE_ADJUSTMENT };

const adjustmentOf = (o: EditorOption) => o.lines.find((l) => isAdjustmentLine(l));
const acceptedLineOf = (o: EditorOption) => o.lines.find((l) => isAcceptedLine(l));

/** An option's price before the accepted price touches it (discount items in), and its two accepted-price lines. */
function listPriceOf(q: EditorQuote, o: EditorOption): { base: number; adj: EditorLine | undefined; acc: EditorLine | undefined } {
  const adj = adjustmentOf(o);
  const acc = acceptedLineOf(o);
  const rest = o.lines.filter((l) => l !== adj && l !== acc);
  return { base: round2(optionTotals(rest, 0, optionHst(q, o)).preDiscount), adj, acc };
}

/**
 * The accepted price's discount line on one option: `amount` off, the reason kept from the line it replaces.
 * A price typed at the price as it stands keeps the line at $0, so it is still pinned (2026-11-04: the
 * accepted price is held, below); only Reset takes it off.
 */
function putAccepted(q: EditorQuote, optionId: string, acc: EditorLine | undefined, amount: number, reason?: string): EditorQuote {
  const off = amount > 0 ? round2(amount) : 0;
  const patch = { uom: "flat", qty: 1, unitPrice: off > 0 ? -off : 0, include: true, costOverride: null, manualCost: null, ...(reason !== undefined ? { clientNote: reason } : {}) };
  return acc ? updateLine(q, optionId, acc.id, patch) : addLine(q, optionId, { ...discountLine(ACCEPTED_LINE, off), ...patch });
}

/**
 * A version saved before 2026-11-04 may carry one Discount Rate that every option follows. The first time
 * an accepted price is set or reset, that rate is handed to each option as its own accepted price discount
 * (the same dollars, so no price moves), with the version's reason, and the rate and reason are cleared.
 * From then on each option's accepted price is its own.
 */
export function detachVersionDiscount(q: EditorQuote): EditorQuote {
  if (!q.discountRate) return q;
  const reason = q.discountReason ?? "";
  let next: EditorQuote = { ...q, discountRate: 0, discountReason: null };
  for (const o of q.options) {
    const off = -optionTotals(o.lines, q.discountRate, optionHst(q, o)).discount;
    if (!(off > 0)) continue;
    const { acc } = listPriceOf(q, o);
    next = putAccepted(next, o.id, acc, round2(off + (acc ? -(lineTotal(acc) ?? 0) : 0)), reason);
  }
  return next;
}

/**
 * The highest accepted price an option takes (2026-11-04): what the slider and the discount items make,
 * with no accepted-price discount. Null when nothing is priced.
 */
export function priceCeiling(q: EditorQuote, optionId: string): number | null {
  const o = q.options.find((x) => x.id === optionId);
  if (!o) return null;
  const { base } = listPriceOf(q, o);
  return base > 0 ? base : null;
}

/**
 * "They accept this price" (Albert, 2026-10-22): land this option's price before HST on the amount
 * the customer agreed to. **This option only (Albert, 2026-11-04: "it should only apply to the selected
 * option and not carry over to the other items. Same as the discount section").** The difference is this
 * option's "Accepted price discount", a dollar line in its Discounts section like a discount item, updated
 * in place and removed when the price typed is the price as it stands. No other option moves (an old
 * version rate is first handed to each, `detachVersionDiscount()`). An option with nothing priced changes
 * nothing.
 *
 * **Never above that price (Albert, 2026-11-04: "lets block it. This means any pricing increases
 * should be added in as private line items; or increased rates. The goal is to have less change for
 * mistakes").** A price above `priceCeiling()` changes nothing; the card says how to charge more. The
 * 2026-10-22 above-list "Accepted price adjustment" line is no longer made; one on an older quote is
 * taken off by any accepted price typed now, and by Reset.
 */
export function setAcceptedPrice(q: EditorQuote, optionId: string, acceptedPreTax: number | null): EditorQuote {
  if (!q.options.some((x) => x.id === optionId) || acceptedPreTax === null || !(acceptedPreTax >= 0)) return q;
  const price = round2(acceptedPreTax);
  const ceiling = priceCeiling(q, optionId);
  if (ceiling === null || price > ceiling) return q;
  const q0 = detachVersionDiscount(q);
  const o = q0.options.find((x) => x.id === optionId)!;
  const { base, adj, acc } = listPriceOf(q0, o);
  return putAccepted(adj ? removeLine(q0, optionId, adj.id) : q0, optionId, acc, round2(base - price));
}

/** What the customer pays on one option: the price before HST plus the HST it charges. */
const totalOf = (q: EditorQuote, o: EditorOption) => optionTotals(o.lines, q.discountRate, optionHst(q, o)).total;

/**
 * What the customer would pay on this option at an accepted price of `preTax` before HST. Null when that
 * price can't be set (nothing priced, or above `priceCeiling()`).
 */
export function totalAtPrice(q: EditorQuote, optionId: string, preTax: number): number | null {
  const ceiling = priceCeiling(q, optionId);
  if (ceiling === null || !(preTax >= 0) || round2(preTax) > ceiling) return null;
  const n = setAcceptedPrice(q, optionId, preTax);
  const o = n.options.find((x) => x.id === optionId);
  return o ? totalOf(n, o) : null;
}

/** The most the customer can be asked to pay on this option: the total at `priceCeiling()`. */
export const totalCeiling = (q: EditorQuote, optionId: string): number | null => {
  const c = priceCeiling(q, optionId);
  return c === null ? null : totalAtPrice(q, optionId, c);
};

/**
 * **The accepted price is the final amount the customer pays (Albert, 2026-11-21: "It should be the FINAL
 * value they pay, accounting for all labor and material HST if there is any").** Lands this option's total,
 * HST included where the option or a material line charges it, on `total`: the price before HST that gets
 * there is found and set with `setAcceptedPrice()`, so the accepted price discount is still a pre-tax line
 * and Airtable's maths do not change. HST is rounded to the cent, so now and then a total is a cent off
 * every reachable one; the nearest is taken (the lower on a tie). Above `totalCeiling()`, or with nothing
 * priced, nothing changes.
 */
export function setAcceptedTotal(q: EditorQuote, optionId: string, total: number | null): EditorQuote {
  return landTotal(q, optionId, total) ?? q;
}

/**
 * A held price before HST above the list (Albert, 2026-11-21: "As long as the price stays locked at what was typed.
 * you can adjust the hst and margin as much as needed to account for it"): when holding what the customer pays needs
 * more than the slider and the discounts make (HST turned off, a line deleted, a bigger discount), the difference goes
 * in as the private "Accepted price adjustment" line, which the customer reads in the Private section's one row. The
 * accepted price discount stays, at $0, so its reason is kept. Only `holdAccepted()` reaches this, behind the editor's
 * confirmation; a price typed in the card still never goes above the list (2026-11-04). Null with nothing priced.
 */
function holdAtPrice(q: EditorQuote, optionId: string, preTax: number): EditorQuote | null {
  const ceiling = priceCeiling(q, optionId);
  if (ceiling === null || !(preTax >= 0)) return null;
  if (round2(preTax) <= ceiling) return setAcceptedPrice(q, optionId, preTax);
  const q0 = detachVersionDiscount(q);
  const o = q0.options.find((x) => x.id === optionId)!;
  const { base, adj, acc } = listPriceOf(q0, o);
  const up = round2(preTax - base);
  const n = acc ? putAccepted(q0, optionId, acc, 0) : q0;
  const patch = { uom: "flat", qty: 1, unitPrice: up, include: true, costOverride: null, manualCost: null };
  return adj ? updateLine(n, optionId, adj.id, patch) : addLine(n, optionId, { ...manualLine(PRIVATE_SECTION, PRICE_ADJUSTMENT), ...patch });
}

const optTotal = (q: EditorQuote, optionId: string) => {
  const o = q.options.find((x) => x.id === optionId);
  return o ? totalOf(q, o) : null;
};

/**
 * `setAcceptedTotal()`, null when the total can't be landed (above the ceiling, nothing priced). With `markup`, a
 * total above the ceiling is landed too, through `holdAtPrice()`.
 */
function landTotal(q: EditorQuote, optionId: string, total: number | null, markup = false): EditorQuote | null {
  if (total === null || !(total >= 0)) return null;
  const q0 = detachVersionDiscount(q);
  const o = q0.options.find((x) => x.id === optionId);
  const ceiling = priceCeiling(q0, optionId);
  const top = ceiling === null ? null : totalAtPrice(q0, optionId, ceiling);
  const want = round2(total);
  if (!o || ceiling === null || top === null || (!markup && want > top)) return null;
  // Each dollar off before HST takes 1.13 off the total when the option charges HST (the accepted price
  // discount, and the private adjustment above the list, are then taxed like every non-material line), 1 when it doesn't.
  const k = optionHst(q0, o) ? 1 + HST_RATE : 1;
  const guess = round2(ceiling - (top - want) / k);
  let best: { n: EditorQuote; t: number } | null = null;
  for (let i = -3; i <= 3; i++) {
    const p = round2(guess + i / 100);
    if (p < 0 || (!markup && p > ceiling)) continue;
    const n = markup ? holdAtPrice(q0, optionId, p) : setAcceptedPrice(q0, optionId, p);
    const t = n ? optTotal(n, optionId) : null;
    if (!n || t === null) continue;
    const d = Math.abs(t - want);
    const bd = best ? Math.abs(best.t - want) : Infinity;
    if (d < bd - 1e-9 || (Math.abs(d - bd) < 1e-9 && best && t < best.t)) best = { n, t };
  }
  return best ? best.n : null;
}

/** Whether an accepted price is set on this option: its discount line, an older above-list line, or an old version rate. */
export const acceptedIsSet = (q: EditorQuote, o: EditorOption) => q.discountRate !== 0 || !!adjustmentOf(o) || !!acceptedLineOf(o);

/** The reason the customer sees beside this option's accepted price discount, kept on that line. */
export const acceptedReason = (o: EditorOption) => acceptedLineOf(o)?.clientNote ?? "";

/** Set the reason on this option's accepted price discount; nothing when it has none. */
export function setAcceptedReason(q: EditorQuote, optionId: string, reason: string): EditorQuote {
  const o = q.options.find((x) => x.id === optionId);
  const acc = o ? acceptedLineOf(o) : undefined;
  return acc ? updateLine(q, optionId, acc.id, { clientNote: reason.trim() }) : q;
}

/**
 * Reset (Albert, 2026-11-04: "Pressing reset should clear all 3 out"): back to the price the slider and
 * the discount items make, on this option only: its accepted price discount and adjustment line come off.
 * Other options keep theirs (an old version rate is first handed to each). The discount items stay.
 */
export function resetAccepted(q: EditorQuote, optionId: string): EditorQuote {
  const q0 = detachVersionDiscount(q);
  const o = q0.options.find((x) => x.id === optionId);
  if (!o) return q0;
  return o.lines.filter((l) => isAdjustmentLine(l) || isAcceptedLine(l)).reduce((acc, l) => removeLine(acc, optionId, l.id), q0);
}

/**
 * A change after acceptance prices from the contract as it stands (Albert, 2026-12-16: Make a change "not reflecting on
 * Sharif's quote"). The accepted price discount it carries over is the discount the customer was given, in dollars; on a
 * change it is an ordinary discount item, not a held price, so the work added or taken off on the change moves what the
 * customer pays. Held, it swallowed every edit: three more bins on Q-1113's change 2 went into the discount and the total
 * stayed put. Renamed to the words the customer already reads ("Discount · reason"), so the copy is unchanged; an old
 * above-list "Accepted price adjustment" becomes an ordinary private line. An accepted price typed on the change itself
 * is held as usual. The same quote back when there is nothing to release.
 */
export function releaseAccepted(q: EditorQuote): EditorQuote {
  if (!q.options.some((o) => o.lines.some((l) => isAcceptedLine(l) || isAdjustmentLine(l)))) return q;
  return {
    ...q,
    options: q.options.map((o) => ({
      ...o,
      lines: o.lines.map((l) =>
        isAcceptedLine(l) ? { ...l, description: acceptedLabel(l.clientNote) } : isAdjustmentLine(l) ? { ...l, description: AGREED_ADJUSTMENT } : l,
      ),
    })),
  };
}

/** What an old "Accepted price adjustment" is called on a change (`releaseAccepted()`): a private line like any other. */
export const AGREED_ADJUSTMENT = "Agreed price adjustment";

/**
 * The accepted price stays where it was across a change to the slider or the discount items
 * (Albert, 2026-11-04: "Accepted price is the master value that overrides the discount % adjustment,
 * the contractor/standard/premium slider"). With no accepted price set, `next` is returned as it is.
 * When holding it would need a markup, `next` is returned as it is too, and the editor's
 * `holdAccepted()` refuses the change.
 */
function keepAccepted(before: EditorQuote, optionId: string, next: EditorQuote): EditorQuote {
  const o = before.options.find((x) => x.id === optionId);
  if (!o || !acceptedIsSet(before, o)) return next;
  // The total the customer pays is what is held (2026-11-21), HST included.
  return landTotal(next, optionId, totalOf(before, o)) ?? next;
}

/** What the accepted price itself is on an option: its lines and any old version rate. A change here is the accepted price being set. */
function acceptedSig(q: EditorQuote, o: EditorOption): string {
  const one = (l: EditorLine | undefined) => (l ? [l.unitPrice, l.include, l.qty] : null);
  return JSON.stringify([q.discountRate, one(acceptedLineOf(o)), one(adjustmentOf(o))]);
}

/** `price` is before HST; `total` is what the customer pays, the accepted price as the card shows it (2026-11-21). */
export type HoldRefusal = { optionId: string; name: string; price: number; total: number };

/** One option's money, as the hold's confirmation shows it before and after. */
export type HoldFigures = { subtotal: number; hst: number; marginPct: number | null; profit: number; adjustment: number };

/**
 * An option the hold had to move more than a discount (2026-11-21): its HST changed, or keeping the price needed the
 * private adjustment above the list. The editor asks before it applies the change (Albert: "If there needs to be a
 * warning modal popout to confirm the change and what has been affected. id much rather have that").
 */
export type HoldChange = { optionId: string; name: string; total: number; before: HoldFigures; after: HoldFigures; hstChanged: boolean; markup: boolean };

const adjustmentAmount = (o: EditorOption) => {
  const a = adjustmentOf(o);
  return a ? (lineTotal(a) ?? 0) : 0;
};

function figures(q: EditorQuote, o: EditorOption): HoldFigures {
  const t = optionTotals(o.lines, q.discountRate, optionHst(q, o));
  return { subtotal: t.subtotal, hst: t.hst, marginPct: t.marginPct, profit: t.profit, adjustment: round2(adjustmentAmount(o)) };
}

/**
 * **The accepted price is held, firmly (Albert, 2026-11-04: "Keep this a firm rule. When the accepted price
 * is edited. no other pricing adjustments like discounts can move that accepted price number. Meaning the
 * margins and discount % can change there. But the value doesnt change").** Run by the editor on every
 * change: for each option whose accepted price is set and was not itself just set, reset or cleared, the
 * total the customer pays stays exactly where it was (HST included since 2026-11-21: "the FINAL value they
 * pay"); the option's accepted price discount takes up whatever else moved (discount items, the slider, the
 * Contractor level, lines, HST), so the price before HST, the HST, the margin and the total discount % change and
 * the price does not.
 *
 * **Locked, whatever it takes (Albert, 2026-11-21: "As long as the price stays locked at what was typed. you can
 * adjust the hst and margin as much as needed to account for it").** A change that could only be held by going
 * above the list price (HST turned off, a line deleted, a bigger discount) is no longer refused: the price before
 * HST goes up through the private adjustment line (`holdAtPrice()`). Every option where that happens, or whose HST
 * changed, comes back in `confirm` with its figures before and after, and the editor applies the change only once
 * someone confirms. Refused only when the option has nothing priced left to hold the price on.
 */
export function holdAccepted(before: EditorQuote, next: EditorQuote): { quote: EditorQuote; refused: HoldRefusal | null; confirm: HoldChange[] } {
  let q = next;
  const confirm: HoldChange[] = [];
  for (const o of before.options) {
    if (!acceptedIsSet(before, o)) continue;
    const n = next.options.find((x) => x.id === o.id);
    if (!n || acceptedSig(before, o) !== acceptedSig(next, n)) continue;
    const target = totalOf(before, o);
    const cur = q.options.find((x) => x.id === o.id)!;
    if (totalOf(q, cur) !== target) {
      const landed = landTotal(q, o.id, target) ?? landTotal(q, o.id, target, true);
      if (!landed) return { quote: before, refused: { optionId: o.id, name: o.name, price: optionTotals(o.lines, before.discountRate, optionHst(before, o)).subtotal, total: target }, confirm: [] };
      q = landed;
    }
    const after = q.options.find((x) => x.id === o.id)!;
    const was = figures(before, o);
    const now = figures(q, after);
    const hstChanged = now.hst !== was.hst;
    const markup = now.adjustment > was.adjustment;
    if (hstChanged || markup) confirm.push({ optionId: o.id, name: o.name, total: target, before: was, after: now, hstChanged, markup });
  }
  return { quote: q, refused: null, confirm };
}

/** The accepted price from a total discount percent: everything off the list price, discount items included. */
export function setTotalDiscount(q: EditorQuote, optionId: string, pct: number | null): EditorQuote {
  const o = q.options.find((x) => x.id === optionId);
  if (!o || pct === null) return q;
  const price = priceAtTotalDiscount(grossOf(o.lines), pct);
  return price === null ? q : setAcceptedPrice(q, optionId, Math.max(0, price));
}

/** The accepted price from a margin percent on the option's cost. */
export function setMarginTarget(q: EditorQuote, optionId: string, pct: number | null): EditorQuote {
  const o = q.options.find((x) => x.id === optionId);
  if (!o || pct === null) return q;
  const price = priceAtMargin(optionTotals(o.lines, 0, optionHst(q, o)).cost, pct);
  return price === null ? q : setAcceptedPrice(q, optionId, Math.max(0, price));
}

// ---------- discount items (2026-11-04) ----------
//
// Albert: "another discount section on the left side of the accepted price card; there is a place to
// put multiple discount items. This is separate from the reset and is persistent until removed." Each
// is a line in the Discounts section priced below zero (one, flat), so calc.ts and Airtable count it
// like any other line. The accepted price keeps them where they are and moves its own adjustment.

/** A discount item's line: `amount` is what comes off, in dollars. */
export function discountLine(label: string, amount: number): EditorLine {
  return { ...manualLine(DISCOUNTS_SECTION, label), uom: "flat", qty: 1, unitPrice: -Math.abs(round2(amount)), costOverride: null, manualCost: null };
}

/**
 * What someone typed as a discount item: dollars only (Albert, 2026-11-04: "please only allow for
 * dollar discounts in the discounts tab"; "discounts are dollar line values only. not % by the way"),
 * "250" or "$250". A percent, or anything that isn't a positive amount, is null.
 */
export function discountAmountFrom(text: string): number | null {
  const t = text.trim();
  if (t.includes("%")) return null;
  const n = parseNum(t);
  return n !== null && n > 0 ? round2(n) : null;
}

export function addDiscount(q: EditorQuote, optionId: string, label: string, amount: number): EditorQuote {
  if (!(amount > 0)) return q;
  return keepAccepted(q, optionId, settleContractor(addLine(q, optionId, discountLine(label.trim() || "Discount", amount))));
}

export function updateDiscount(q: EditorQuote, optionId: string, lineId: string, patch: { label?: string; amount?: number }): EditorQuote {
  const next = mapLine(q, optionId, lineId, (l) =>
    !isDiscountLine(l) || isContractorLine(l) || isAcceptedLine(l)
      ? l
      : { ...l, ...(patch.label !== undefined ? { description: patch.label.trim() || "Discount" } : {}), ...(patch.amount !== undefined && patch.amount > 0 ? { unitPrice: -round2(patch.amount) } : {}) },
  );
  return keepAccepted(q, optionId, settleContractor(next));
}

export function removeDiscount(q: EditorQuote, optionId: string, lineId: string): EditorQuote {
  const o = q.options.find((x) => x.id === optionId);
  const l = o?.lines.find((x) => x.id === lineId);
  if (!l || !isDiscountLine(l) || isContractorLine(l) || isAcceptedLine(l)) return q;
  return keepAccepted(q, optionId, settleContractor(removeLine(q, optionId, lineId)));
}

/**
 * Keep every option's Contractor discount in step (2026-11-04): on a Contractor option one line,
 * "Contractor pricing (10% off)", is 10% of the list price as it stands; on any other level there is
 * none. Run after every change (the editor's apply), so the 10% follows the lines. Returns the same
 * quote when nothing moved.
 */
export function settleContractor(q: EditorQuote): EditorQuote {
  let changed = false;
  const options = q.options.map((o) => {
    const mine = o.lines.filter((l) => isContractorLine(l));
    if (levelOf(o) !== "Contractor") {
      if (!mine.length) return o;
      changed = true;
      return { ...o, lines: o.lines.filter((l) => !isContractorLine(l)) };
    }
    const amount = contractorAmount(grossOf(o.lines));
    const [first, ...extra] = mine;
    if (first && !extra.length && first.unitPrice === -amount && first.include && first.qty === 1) return o;
    changed = true;
    const others = o.lines.filter((l) => !isContractorLine(l));
    if (!(amount > 0)) return { ...o, lines: others };
    const line = first ? { ...first, qty: 1, include: true, uom: "flat", unitPrice: -amount } : discountLine(CONTRACTOR_LINE, amount);
    return { ...o, lines: [...others, line] };
  });
  return changed ? { ...q, options } : q;
}

/** A discount typed in dollars on an option (2026-10-22): the same as accepting the list price less that amount. */
export function setDiscountAmount(q: EditorQuote, optionId: string, amount: number | null): EditorQuote {
  const o = q.options.find((x) => x.id === optionId);
  if (!o || amount === null || !(amount >= 0)) return q;
  const { base } = listPriceOf(q, o);
  return setAcceptedPrice(q, optionId, Math.max(0, round2(base - amount)));
}

/**
 * A restored draft keeps its lines and terms but always shows the customer and site as they
 * are now, so a draft saved last week can never show (or later save) an old address.
 */
export function withCustomerFrom(draft: EditorQuote, current: EditorQuote): EditorQuote {
  const { customerName, siteAddress, siteCity, ghlContactId, ghlOpportunityId, addressStatus, projectNumber, notionProjectUrl } = current;
  return { ...draft, customerName, siteAddress, siteCity, ghlContactId, ghlOpportunityId, addressStatus, projectNumber, notionProjectUrl };
}

// ---------- starting points ----------

export function blankQuote(): EditorQuote {
  return addOption(
    { quoteRecordId: null, customerName: "", siteAddress: "", siteCity: "", ghlContactId: null, ghlOpportunityId: null, addressStatus: null, projectNumber: null, notionProjectUrl: null, discountRate: 0, showHst: true, options: [] },
    "Option 1",
  );
}

/**
 * Where the editor keeps a quote's unsaved draft on this device. Keyed by the editor quote's own
 * `quoteRecordId` (which holds the version's record id). Anything that hands the editor a draft (the
 * Site sheet's Build stair options) must use this, never build the key itself: on 2026-10-28 it keyed by
 * the Quotes record instead, and the editor opened without the new options.
 */
export const draftKey = (q: Pick<EditorQuote, "quoteRecordId">) => `titan-quote-draft:${q.quoteRecordId ?? "new"}`;

// ---------- autosave (Albert, 2026-11-05) ----------

/**
 * The quote with its option and line ids put through `ids` (an id not in it stays as it is). An
 * autosave hands back the record each new line and option became; the editor keeps its own ids
 * on screen, so rows never remount mid-edit, and this turns them into Airtable's before anything
 * is saved, compared or kept on the device.
 */
export function renameIds(q: EditorQuote, ids: Readonly<Record<string, string>>): EditorQuote {
  if (Object.keys(ids).length === 0) return q;
  // The options a bundle rule is locked to follow their ids (2026-11-30).
  return {
    ...q,
    ...(q.bundle ? { bundle: renameBundle(q.bundle, ids) } : {}),
    options: q.options.map((o) => ({ ...o, id: ids[o.id] ?? o.id, lines: o.lines.map((l) => (ids[l.id] ? { ...l, id: ids[l.id] } : l)) })),
  };
}

/** `ids` the other way round: Airtable's record back to the editor's own id. */
export function invertIds(ids: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(ids).map(([mine, rec]) => [rec, mine]));
}

/**
 * The quote with every option and line id used once (the same quote when they already are). Two
 * lines sharing an id would both be renamed to one record after an autosave, and every save after
 * would make a line and detach another; a second use gets a new id instead.
 */
export function distinctIds(q: EditorQuote): EditorQuote {
  const seen = new Set<string>();
  let renamed = false;
  const own = (id: string, prefix: "opt" | "line") => {
    if (!seen.has(id)) {
      seen.add(id);
      return id;
    }
    renamed = true;
    const next = newId(prefix);
    seen.add(next);
    return next;
  };
  const options = q.options.map((o) => {
    const id = own(o.id, "opt");
    const lines = o.lines.map((l) => {
      const lid = own(l.id, "line");
      return lid === l.id ? l : { ...l, id: lid };
    });
    return id === o.id && lines.every((l, i) => l === o.lines[i]) ? o : { ...o, id, lines };
  });
  return renamed ? { ...q, options } : q;
}

/**
 * Whether this device holds unsaved changes for a version, read from what is stored under its
 * `draftKey`: when they were kept, "unknown" when the draft has no time, null when there are none.
 * Sending is held while there are (Albert, 2026-11-05: "grey out the send button if there is an
 * outstanding unsaved version"). Something the editor itself could not read is no draft, as the
 * editor treats it.
 */
export function unsavedDraftAt(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { savedAt?: unknown; quote?: unknown } | null;
    if (!d || typeof d !== "object" || !d.quote || typeof d.quote !== "object") return null;
    return typeof d.savedAt === "string" && d.savedAt ? d.savedAt : "unknown";
  } catch {
    return null;
  }
}

export function fromQuote(quote: Quote): EditorQuote {
  return {
    quoteRecordId: quote.id,
    customerName: quote.customerName ?? "",
    siteAddress: quote.siteAddress ?? "",
    siteCity: quote.siteCity ?? "",
    ghlContactId: quote.link?.ghlContactId ?? null,
    ghlOpportunityId: quote.link?.ghlOpportunityId ?? null,
    addressStatus: quote.link?.addressStatus ?? null,
    projectNumber: quote.link?.projectNumber ?? null,
    notionProjectUrl: quote.link?.notionProjectUrl ?? null,
    discountRate: quote.discountRate,
    showHst: quote.showHst,
    discountReason: quote.discountReason ?? null,
    itemised: quote.itemised ?? false,
    schedule: quote.schedule ?? null,
    ...(quote.combined ? { combined: quote.combined } : {}),
    ...(quote.bundle ? { bundle: quote.bundle } : {}),
    options: quote.options.map((o) => ({
      id: o.id,
      name: o.name,
      description: o.description ?? "",
      recommended: o.recommended,
      serviceLevel: levelOf(o),
      crew: o.crew,
      privateLabel: o.privateLabel ?? null,
      scope: o.scope ?? null,
      ...(o.part ? { part: o.part } : {}),
      ...(o.notOffered ? { notOffered: true as const } : {}),
      ...(o.showHst !== undefined ? { showHst: o.showHst } : {}),
      ...(o.sqftOk ? { sqftOk: o.sqftOk } : {}),
      ...(o.schedule ? { schedule: o.schedule } : {}),
      ...(o.choiceGroup ? { choiceGroup: o.choiceGroup } : {}),
      lines: o.lines.map((l: QuoteLine): EditorLine => ({
        id: l.id,
        sourceKind: l.sourceKind,
        sourceId: l.sourceId,
        labourType: l.labourType,
        spec: l.spec,
        description: l.description ?? "",
        contractor: l.contractor,
        materialId: l.materialId ?? null,
        ...(l.materialPrice != null ? { materialPrice: l.materialPrice } : {}),
        ...(l.materialCost != null ? { materialCost: l.materialCost } : {}),
        stairCategory: l.stairCategory ?? null,
        area: l.area ?? "",
        uom: l.uom,
        clientNote: l.clientNote ?? "",
        lineType: l.lineType,
        section: l.section,
        include: l.include,
        qty: l.qty,
        waste: l.waste,
        unitPrice: l.unitPrice,
        unitPriceSnap: l.unitPriceSnap,
        unitCostSnap: l.unitCostSnap,
        costOverride: l.costOverride,
        manualCost: l.manualCost,
        minChargeSnap: l.minChargeSnap,
        noHst: l.noHst ?? false,
        hasSource: l.hasSource,
        ...(l.choiceLine ? { choiceLine: true as const } : {}),
        ...(l.link ? { link: l.link } : {}),
        ...(l.glueByWidth ? { glueByWidth: true as const } : {}),
        ...(l.choiceKey ? { choiceKey: l.choiceKey } : {}),
        ...(l.boxSf ? { boxSf: l.boxSf } : {}),
        ...(l.changeKind ? { changeKind: l.changeKind } : {}),
        ...(l.bought ? { bought: l.bought } : {}),
        ...(l.costSource ? { costSource: l.costSource } : {}),
        ...(l.installerNote ? { installerNote: l.installerNote } : {}),
      })),
    })),
  };
}

/** Parse what someone typed into a number cell: blank means "no value" (use the card), not zero. */
export function parseNum(text: string): number | null {
  const t = text.replace(/[$,\s]/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
