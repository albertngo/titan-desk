import { describe, expect, it } from "vitest";
import { acceptedCopy, buildAcceptance, type AcceptInput } from "../src/lib/accept/plan";
import type { Terms } from "../src/lib/accept/terms";
import { bundleMoney, HST_RATE, optionTotals, round2, withBundle } from "../src/lib/calc";
import { fromAcceptance } from "../src/lib/contract/model";
import { fromQuote, renameIds, setBundle } from "../src/lib/editor/model";
import {
  BUNDLE_LABEL,
  bundleEmailLine,
  bundleField,
  bundleFor,
  bundleNote,
  cleanBundle,
  copyBundle,
  nextStep,
  optionStepWords,
  stepWords,
  type BundleDiscount,
} from "../src/lib/pricing/bundle";
import { cleanEditorQuote, fingerprint, planSave } from "../src/lib/quotes/savePlan";
import { VERSION } from "../src/lib/airtable/fields";
import type { Quote, QuoteLine, QuoteOption } from "../src/lib/quotes/types";
import { customerCopy, discountRows, offeredBundle, parseCopy, serializeCopy, type Letterhead } from "../src/lib/send/copy";

/* Invented numbers and people only (quote/CLAUDE.md rule 4). The bundle discount, Albert 2026-11-30. */

let seq = 0;
const line = (p: Partial<QuoteLine>): QuoteLine => ({
  id: `recLINE${String(++seq).padStart(10, "0")}`,
  lineType: "Install",
  section: "Install",
  include: true,
  qty: 100,
  waste: null,
  unitPrice: null,
  unitPriceSnap: 10,
  unitCostSnap: 5,
  costOverride: null,
  manualCost: null,
  minChargeSnap: null,
  hasSource: true,
  sourceKind: "rate",
  sourceId: "recRATE0000000001",
  labourType: "Click install",
  spec: "Standard",
  description: "Click install",
  area: null,
  uom: "sqft",
  contractor: "Crew Alpha",
  clientNote: null,
  sortOrder: seq,
  airtableTotal: null,
  airtableCost: null,
  ...p,
});

const option = (id: string, name: string, part: QuoteOption["part"], price: number, p: Partial<QuoteOption> = {}): QuoteOption => {
  const lines = [line({ unitPriceSnap: price / 100 })];
  return { id, name, description: null, sortOrder: 1, recommended: false, serviceLevel: null, crew: null, lines, part, airtable: { ...optionTotals(lines, 0, true) }, ...p };
};

const OAK = "recOPTOAK00000001";
const VINYL = "recOPTVINYL000001";
const UP = "recOPTUPSTAIRS001";
const STAIRS = "recOPTSTAIRS00001";

const quote = (p: Partial<Quote> = {}): Quote => ({
  id: "recVERSION0000001",
  quoteId: "Q-9100 v2",
  version: 2,
  status: "Sent",
  basis: "Measured",
  showHst: true,
  itemised: false,
  discountRate: 0,
  validUntil: "2026-12-30",
  sentAt: "2026-11-30",
  sendBlock: null,
  customerToken: "b".repeat(32),
  sentBy: "pat.quoter@example.com",
  sentTo: "Email",
  notes: null,
  customerName: "Sam Sample",
  siteAddress: "1 Sample Street",
  siteCity: "Testville",
  link: null,
  options: [
    option(OAK, "Oak", "Main floor", 10_000),
    option(VINYL, "Vinyl", "Main floor", 6_000),
    option(UP, "Carpet", "Upper floor", 4_000),
    option(STAIRS, "Caps", "Main stairs", 2_000, { scope: "Stairs" }),
  ],
  legacyLineCount: 0,
  ...p,
});

const RULES: BundleDiscount = {
  any: 300,
  rules: [
    { parts: ["Main floor", "Main stairs"], amount: 500 },
    { parts: ["Main floor", "Upper floor", "Main stairs"], amount: 900 },
    { parts: ["Main floor", "Main stairs"], pins: { "Main floor": VINYL }, amount: 200 },
  ],
};

const pick = (part: string, ref: string) => ({ part, ref });
const COMPANY: Letterhead = { name: "Titan Flooring", address: null, phone: null, email: "hello@example.com", website: null };
const copyOf = (q: Quote) => customerCopy(q, { sentOn: "2026-11-30", validUntil: "2026-12-30", company: COMPANY });
const TERMS: Terms = { id: "recTermsAAAAAAAAA", on: "2026-11-30" };
const input = (optionIndexes: number[]): AcceptInput => ({ optionIndexes, addOns: [], name: "Sam Sample", terms: true, termsId: TERMS.id, signature: null, reason: null });
const NOW = new Date("2026-12-01T19:14:00Z");

describe("which bundle discount fits", () => {
  it("needs two or more Parts; one Part, or nothing set, gets none", () => {
    expect(bundleFor(RULES, [pick("Main floor", OAK)])).toBeNull();
    expect(bundleFor(null, [pick("Main floor", OAK), pick("Main stairs", STAIRS)])).toBeNull();
    // Two picks for one Part are one Part.
    expect(bundleFor(RULES, [pick("Main floor", OAK), pick("Main floor", VINYL)])).toBeNull();
  });

  it("the rule covering the most Parts wins, then a locked one, and anything no rule fits takes the default", () => {
    expect(bundleFor(RULES, [pick("Main floor", OAK), pick("Main stairs", STAIRS)])?.amount).toBe(500);
    expect(bundleFor(RULES, [pick("Main floor", OAK), pick("Upper floor", UP), pick("Main stairs", STAIRS)])?.amount).toBe(900);
    // Locked to Vinyl: smaller than the default and still the one that applies (Albert: "specifics").
    expect(bundleFor(RULES, [pick("Main floor", VINYL), pick("Main stairs", STAIRS)])).toEqual({ amount: 200, rule: RULES.rules[2] });
    expect(bundleFor(RULES, [pick("Main floor", OAK), pick("Upper floor", UP)])).toEqual({ amount: 300, rule: null });
  });

  it("a specific rule at $0 means nothing for that pairing; a blank one is no rule", () => {
    const b: BundleDiscount = { any: 300, rules: [{ parts: ["Main floor", "Upper floor"], amount: 0 }, { parts: ["Main floor", "Main stairs"], amount: null }] };
    expect(bundleFor(b, [pick("Main floor", OAK), pick("Upper floor", UP)])).toBeNull();
    expect(bundleFor(b, [pick("Main floor", OAK), pick("Main stairs", STAIRS)])?.amount).toBe(300);
    expect(bundleFor({ any: null, rules: [] }, [pick("Main floor", OAK), pick("Upper floor", UP)])).toBeNull();
  });

  it("the next step: the biggest bundle one more Part gives, naming the option only when the others don't get it", () => {
    const offers = [
      { ...pick("Main floor", OAK), name: "Oak" },
      { ...pick("Main floor", VINYL), name: "Vinyl" },
      { ...pick("Upper floor", UP), name: "Carpet" },
      { ...pick("Main stairs", STAIRS), name: "Caps" },
    ];
    const one = nextStep(RULES, [pick("Main floor", OAK)], offers)!;
    expect(one).toEqual({ part: "Main stairs", name: null, amount: 500 });
    expect(stepWords(one, 0)).toBe("Add Main stairs and save $500.");
    expect(optionStepWords(one)).toBe("Save $500 when you add Main stairs.");
    const two = nextStep(RULES, [pick("Main floor", OAK), pick("Main stairs", STAIRS)], offers)!;
    expect(stepWords(two, 500)).toBe("Add Upper floor and save $900 instead of $500.");
    // From the stairs, only Oak reaches $500 (Vinyl is locked to $200).
    expect(nextStep(RULES, [pick("Main stairs", STAIRS)], offers)).toEqual({ part: "Main floor", name: "Oak", amount: 500 });
    expect(nextStep(RULES, [pick("Main floor", OAK), pick("Upper floor", UP), pick("Main stairs", STAIRS)], offers)).toBeNull();
  });
});

describe("the bundle's money (calc.ts)", () => {
  it("is shared by price before HST, the last taking the rounding, and lowers HST only where HST is on everything", () => {
    const m = bundleMoney(500, [
      { subtotal: 10_000, hst: 1300, hstAll: true },
      { subtotal: 2000, hst: 0, hstAll: false },
    ])!;
    expect(m.amount).toBe(500);
    expect(m.shares).toEqual([416.67, 83.33]);
    expect(m.hstOff).toBe(round2(1300 - round2((10_000 - 416.67) * HST_RATE)));
    const t = withBundle({ subtotal: 12_000, hst: 1300, total: 13_300 }, m);
    expect(t).toEqual({ subtotal: 11_500, hst: round2(1300 - m.hstOff), total: round2(11_500 + 1300 - m.hstOff), bundle: 500 });
  });

  it("never takes off more than the options come to, and needs two", () => {
    expect(bundleMoney(5000, [{ subtotal: 1000, hst: 130, hstAll: true }, { subtotal: 500, hst: 65, hstAll: true }])!.amount).toBe(1500);
    expect(bundleMoney(500, [{ subtotal: 1000, hst: 130, hstAll: true }])).toBeNull();
    expect(withBundle({ subtotal: 1, hst: 0, total: 1 }, null)).toEqual({ subtotal: 1, hst: 0, total: 1 });
  });
});

describe("stored on the version", () => {
  it("cleans what it reads: amounts in dollars, two or more Parts, pins only on a rule's Parts", () => {
    expect(cleanBundle(null)).toBeNull();
    expect(cleanBundle("not json")).toBeNull();
    expect(cleanBundle({ any: null, rules: [] })).toBeNull();
    expect(
      cleanBundle({ any: "250", rules: [{ parts: ["Main floor"], amount: 1 }, { parts: ["Main floor", "Upper floor", "Upper floor"], pins: { Basement: VINYL, "Main floor": OAK }, amount: -5 }] }),
    ).toEqual({ any: 250, rules: [{ parts: ["Main floor", "Upper floor"], pins: { "Main floor": OAK }, amount: null }] });
    // A rule saved before 2026-12-17 named the upper floor Upstairs: it reads as Upper floor, pins too.
    expect(cleanBundle({ any: null, rules: [{ parts: ["Main floor", "Upstairs"], pins: { Upstairs: OAK }, amount: 400 }] })).toEqual({
      any: null,
      rules: [{ parts: ["Main floor", "Upper floor"], pins: { "Upper floor": OAK }, amount: 400 }],
    });
  });

  it("saves to its own field, blank when there is none, and joins the fingerprint only when set", () => {
    const q = fromQuote(quote());
    const set = setBundle(q, RULES);
    expect(planSave(q, set).version[VERSION.bundle]).toBe(bundleField(RULES));
    expect(planSave(set, setBundle(set, null)).version[VERSION.bundle]).toBeNull();
    expect(planSave(q, q).version[VERSION.bundle]).toBeUndefined();
    expect(fingerprint(q)).toBe(fingerprint(setBundle(q, null)));
    expect(fingerprint(set)).not.toBe(fingerprint(q));
    // A draft on the device keeps it.
    expect(cleanEditorQuote(JSON.parse(JSON.stringify(set))).bundle).toEqual(RULES);
  });

  it("a rule locked to an option follows the option's new id", () => {
    const q = setBundle(fromQuote(quote()), RULES);
    const renamed = renameIds(q, { [VINYL]: "recOPTNEWVINYL001" });
    expect(renamed.bundle!.rules[2].pins).toEqual({ "Main floor": "recOPTNEWVINYL001" });
    expect(renamed.options.find((o) => o.name === "Vinyl")!.id).toBe("recOPTNEWVINYL001");
  });
});

describe("on the customer copy", () => {
  it("is frozen on a measured quote with only the rules that can apply to what was sent", () => {
    const copy = copyOf(quote({ bundle: RULES, options: quote().options.filter((o) => o.id !== UP) }));
    expect(copy.bundle).toEqual({ any: 300, rules: [RULES.rules[0], RULES.rules[2]], names: { [VINYL]: "Vinyl" } });
    expect(parseCopy(serializeCopy(copy))!.bundle).toEqual(copy.bundle);
  });

  it("never on a preliminary, and never with one Part", () => {
    expect(copyOf(quote({ bundle: RULES, basis: "Preliminary" })).bundle).toBeUndefined();
    expect(copyBundle(RULES, "Measured", [{ part: "Main floor", ref: OAK, name: "Oak" }])).toBeNull();
    expect(copyOf(quote({ bundle: RULES, options: quote().options.slice(0, 2) })).bundle).toBeUndefined();
  });

  it("tells the customer, in plain words, above the options and in the email", () => {
    const copy = copyOf(quote({ bundle: RULES }));
    expect(bundleNote(offeredBundle(copy))).toEqual({
      title: "Doing more than one area with us?",
      body: "Choose more than one area together and save up to $900 on your project.",
      list: ["Main floor (Vinyl) and Main stairs: save $200", "Main floor and Main stairs: save $500", "Main floor, Upper floor and Main stairs: save $900", "Any other two or more areas: save $300"],
    });
    expect(bundleEmailLine(copy.bundle)).toBe("Doing more than one area with us? Save up to $900 when you choose two or more together.");
    expect(bundleNote({ any: 250, rules: [] })!.body).toBe("Choose two or more areas together and save $250 on your project.");
    expect(bundleNote({ any: null, rules: [{ parts: ["Flooring", "Stairs"], amount: 400 }] })!.body).toBe("Choose flooring and stairs together and save $400 on your project.");
  });
});

describe("accepted together", () => {
  const copy = copyOf(quote({ bundle: RULES }));
  const oak = copy.options.findIndex((o) => o.ref === OAK);
  const stairs = copy.options.findIndex((o) => o.ref === STAIRS);

  it("takes the bundle off the totals, records each option's share, and the schedule is on the lower total", () => {
    const a = buildAcceptance(copy, input([oak, stairs]), { now: NOW, terms: TERMS, method: "link", recordedBy: null, userAgent: null });
    const sent = copy.options[oak].totals.subtotal + copy.options[stairs].totals.subtotal;
    expect(a.totals.bundle).toBe(500);
    expect(a.totals.subtotal).toBe(round2(sent - 500));
    expect(a.picks!.map((p) => p.bundle)).toEqual([416.67, 83.33]);
    expect(round2(a.stages.reduce((s, x) => s + (x.amount ?? 0), 0))).toBe(a.totals.total);
  });

  it("one option alone gets nothing", () => {
    const a = buildAcceptance(copy, input([oak]), { now: NOW, terms: TERMS, method: "link", recordedBy: null, userAgent: null });
    expect(a.totals.bundle).toBeUndefined();
    expect(a.picks!.some((p) => p.bundle)).toBe(false);
  });

  it("the contract shows it as a Bundle discount row that adds up, and keeps no rules", () => {
    const a = buildAcceptance(copy, input([oak, stairs]), { now: NOW, terms: TERMS, method: "link", recordedBy: null, userAgent: null });
    expect(fromAcceptance("v", a).items.map((i) => i.bundle)).toEqual([416.67, 83.33]);
    const view = acceptedCopy(copy, a);
    expect(view.bundle).toBeUndefined();
    const o = view.options[0];
    expect(o.discounts).toEqual([{ label: BUNDLE_LABEL, amount: -500 }]);
    const rows = discountRows(view, o, (n) => n.toFixed(2));
    expect(rows.map((r) => r.label)).toEqual(["Price before discount", BUNDLE_LABEL]);
    expect(Number(rows[0].value) - 500).toBeCloseTo(o.totals.subtotal, 2);
  });
});

describe("a typed line's cost source stays internal (2026-12-06)", () => {
  it("never reaches the customer copy", () => {
    const o = option("recOPT00000000091", "Main floor", "Main floor", 5000);
    const typed = line({ sourceKind: "manual", sourceId: null, description: "Level the hallway", unitPrice: 3, qty: 100, costSource: "SECRET-SUPPLIER-QUOTE-123" });
    const q = quote({ options: [{ ...o, lines: [...o.lines, typed] }] });
    expect(serializeCopy(copyOf(q))).not.toContain("SECRET-SUPPLIER-QUOTE-123");
    expect(serializeCopy(copyOf(q))).toContain("Level the hallway");
  });
});
