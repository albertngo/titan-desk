import { fitsWork } from "../src/lib/payout/team";
import { describe, expect, it } from "vitest";
import { payoutAmount, payoutTotal } from "../src/lib/calc";
import {
  assignOption,
  scopeTotals,
  stairsOptions,
  addCard,
  emptySet,
  addLine,
  buildCards,
  camDescription,
  cardFileName,
  cardSheet,
  cardSig,
  cardTotal,
  cleanPayouts,
  defaultOptionIds,
  duplicateLines,
  labourRate,
  moveLine,
  moveLineTo,
  parsePayouts,
  payoutCandidates,
  pushProblem,
  pushState,
  rateChanged,
  resetRate,
  serializePayouts,
  setLine,
  setPayee,
  linkCards,
  mergeSamePerson,
  setPayeeMerged,
  withPush,
  type PayoutLine,
  type PayoutSet,
} from "../src/lib/payout/cards";
import { findPayee, payeeList, payeeProblem, unmatchedRateNames, type Payee } from "../src/lib/payout/team";
import type { Quote, QuoteLine, QuoteOption, RateCard } from "../src/lib/quotes/types";

/** Contractor payout cards (2026-11-04). Invented names, rates and costs only. */

const M1 = "11111111-1111-1111-1111-111111111111";
const M2 = "22222222-2222-2222-2222-222222222222";
const M3 = "33333333-3333-3333-3333-333333333333";
const M4 = "44444444-4444-4444-4444-444444444444";

let n = 0;
const rec = (p: string) => `rec${p}${String(++n).padStart(14 - p.length, "0")}`.slice(0, 17);

function line(over: Partial<QuoteLine> = {}): QuoteLine {
  return {
    id: rec("L"),
    lineType: "Item",
    section: "Install",
    include: true,
    qty: 100,
    waste: 0,
    unitPrice: null,
    unitPriceSnap: 5,
    unitCostSnap: 2,
    costOverride: null,
    manualCost: null,
    minChargeSnap: null,
    hasSource: true,
    sourceKind: "manual",
    sourceId: null,
    labourType: null,
    spec: null,
    description: "Install vinyl plank",
    area: "Main floor",
    uom: "sqft",
    contractor: "Crew A",
    clientNote: null,
    sortOrder: null,
    airtableTotal: null,
    airtableCost: null,
    ...over,
  };
}

function option(over: Partial<QuoteOption> = {}): QuoteOption {
  return { id: rec("O"), name: "Option", description: null, sortOrder: null, recommended: false, serviceLevel: null, crew: null, lines: [], airtable: {}, ...over };
}

const card: RateCard = {
  rates: [{ id: "recRATE0000000001", labourType: "Install", spec: "Glue down", contractor: "Crew A", uom: "sqft", rate: 4, cost: 1.5, labourCost: 1.2, minCharge: null, defaultWaste: null, materialGroup: "Glue", defaultMaterialId: "recMAT00000000001" }],
  stairs: [
    { id: "recSTAIR000000001", name: "Step", category: "step", size: null, rate: 90, cost: 50, labourCost: 35 },
    { id: "recSTAIR000000002", name: "Riser", category: "riser", size: null, rate: 30, cost: 12, labourCost: 12 },
  ],
  materials: [{ id: "recMAT00000000001", name: "Glue", group: "Glue", cost: 0.4, price: 0.8 }],
};

type Q = Pick<Quote, "id" | "acceptance" | "changeNo" | "options">;
const quote = (options: QuoteOption[], over: Partial<Q> = {}): Q => ({ id: "recVERSION0000001", acceptance: null, changeNo: null, options, ...over });

describe("labourRate: what Titan pays for one unit, labour only", () => {
  it("is the line's cost: a typed override, else the card snap", () => {
    expect(labourRate(line(), card)).toBe(2);
    expect(labourRate(line({ costOverride: 2.25 }), card)).toBe(2.25);
  });

  it("pays a Rate Card line the row's Labor Cost when nothing is typed over (2026-11-22)", () => {
    const l = line({ sourceKind: "rate", sourceId: "recRATE0000000001", materialId: "recMAT00000000001", unitCostSnap: 1.9 });
    expect(labourRate(l, card)).toBe(1.2);
    expect(labourRate({ ...l, materialId: null, unitCostSnap: 1.5 }, card)).toBe(1.2);
    // Only the glue typed: the method is still the card's.
    expect(labourRate({ ...l, costOverride: 2.0, materialCost: 0.5 }, card)).toBe(1.2);
    // A glue line typed before the split (no glue figure): the method reads as the card's.
    expect(labourRate({ ...l, costOverride: 2.6 }, card)).toBe(1.2);
    // A whole-line cost can't be split from the glue.
    expect(labourRate({ ...l, manualCost: 900, qty: 300 }, card)).toBe(1.2);
    // A blank Labor Cost leaves the rate blank to type.
    expect(labourRate(l, { ...card, rates: [{ ...card.rates[0], labourCost: null }] })).toBeNull();
    // A row no longer on the card: the line's own cost.
    expect(labourRate({ ...l, sourceId: "recRATE0000000099" }, card)).toBe(1.9);
  });

  it("pays a Rate Card line's typed cost over the card (2026-12-11)", () => {
    const l = line({ sourceKind: "rate", sourceId: "recRATE0000000001", materialId: "recMAT00000000001", unitCostSnap: 1.9 });
    // Method + glue typed: the method, glue left out.
    expect(labourRate({ ...l, costOverride: 2.6, materialCost: 0.5 }, card)).toBe(2.1);
    // No glue on the line: the typed cost is the method.
    const bare = { ...l, materialId: null, unitCostSnap: 1.5 };
    expect(labourRate({ ...bare, costOverride: 1.75 }, card)).toBe(1.75);
    expect(labourRate({ ...bare, costOverride: 0 }, card)).toBe(0);
    // Typed back to the card's cost: the Labor Cost stands.
    expect(labourRate({ ...bare, costOverride: 1.5 }, card)).toBe(1.2);
    // A typed whole-line cost with no glue, spread over the quantity.
    expect(labourRate({ ...bare, manualCost: 540, qty: 300 }, card)).toBe(1.8);
    // A typed cost wins even when the Labor Cost is blank.
    expect(labourRate({ ...bare, costOverride: 1.75 }, { ...card, rates: [{ ...card.rates[0], labourCost: null }] })).toBe(1.75);
  });

  it("takes a Stair Item's material cost out, and leaves a labour-only snap from before 2026-10-31 alone", () => {
    expect(labourRate(line({ section: "Stairs", sourceKind: "stair", sourceId: "recSTAIR000000001", unitCostSnap: 50, qty: 12, uom: "piece" }), card)).toBe(35);
    expect(labourRate(line({ section: "Stairs", sourceKind: "stair", sourceId: "recSTAIR000000001", unitCostSnap: 35 }), card)).toBe(35);
    expect(labourRate(line({ section: "Stairs", sourceKind: "stair", sourceId: "recSTAIR000000002", unitCostSnap: 12 }), card)).toBe(12);
  });

  it("spreads a typed whole-line cost over the quantity", () => {
    expect(labourRate(line({ manualCost: 450, qty: 300 }), card)).toBe(1.5);
    expect(labourRate(line({ manualCost: 450, qty: 0 }), card)).toBe(450);
  });

  it("knows nothing when the line has no cost", () => {
    expect(labourRate(line({ unitCostSnap: null }), card)).toBeNull();
  });
});

describe("which options are final", () => {
  const a = option({ name: "A", recommended: true });
  const b = option({ name: "B" });
  const c = option({ name: "C", notOffered: true });

  it("defaults to the recommended option, else the first offered", () => {
    expect(defaultOptionIds(quote([a, b]))).toEqual([a.id]);
    expect(defaultOptionIds(quote([c, b, { ...a, recommended: false }]))).toEqual([b.id]);
  });

  it("takes what the customer accepted", () => {
    const acceptance = { option: { index: 1, name: "B", ref: b.id }, addOns: [] } as unknown as Quote["acceptance"];
    expect(defaultOptionIds(quote([a, b], { acceptance }))).toEqual([b.id]);
  });

  it("takes every offered option on a change", () => {
    expect(defaultOptionIds(quote([a, b, c], { changeNo: 1 }))).toEqual([a.id, b.id]);
  });
});

describe("building the cards", () => {
  const install = line({ description: "Install vinyl plank", qty: 400, unitCostSnap: 2 });
  const removal = line({ section: "Removal", description: "Remove carpet", qty: 400, unitCostSnap: 0.5, contractor: "Crew B" });
  const stairs = line({ section: "Stairs", description: "Step", qty: 12, sourceKind: "stair", sourceId: "recSTAIR000000001", unitCostSnap: 50, contractor: "Crew B", uom: "piece" });
  const material = line({ section: "Materials", description: "Vinyl plank", qty: 440, unitCostSnap: 3 });
  const delivery = line({ section: "Delivery", description: "Delivery", qty: 1, unitCostSnap: 60, contractor: null });
  const note = line({ lineType: "Note", description: "Move furniture first" });
  const addOn = line({ include: false, description: "Install quarter round", section: "Install", qty: 50, unitCostSnap: 1 });
  const opt = option({ name: "Vinyl", lines: [delivery, material, stairs, removal, install, note, addOn] });

  it("lists labour only, in section order, never materials, notes or a declined add-on", () => {
    const got = payoutCandidates(quote([opt]), [opt.id], card);
    expect(got.map((l) => l.description)).toEqual(["Install vinyl plank", "Step", "Remove carpet", "Delivery"]);
  });

  it("ticks the labour sections and lists Delivery unticked", () => {
    const got = payoutCandidates(quote([opt]), [opt.id], card);
    expect(got.map((l) => [l.section, l.on])).toEqual([["Install", true], ["Stairs", true], ["Removal", true], ["Delivery", false]]);
  });

  it("counts an add-on the customer took", () => {
    const acceptance = { option: { index: 0, name: "Vinyl", ref: opt.id }, addOns: [{ key: "a", description: "install quarter-round", amount: 100 }] } as unknown as Quote["acceptance"];
    expect(payoutCandidates(quote([opt], { acceptance }), [opt.id], card).map((l) => l.description)).toContain("Install quarter round");
  });

  it("makes one card per contractor, unassigned lines on their own", () => {
    const set = buildCards(quote([opt]), [opt.id], card, null);
    expect(set.cards.map((c) => [c.contractor, c.lines.map((l) => l.description)])).toEqual([
      ["Crew A", ["Install vinyl plank"]],
      ["Crew B", ["Step", "Remove carpet"]],
      ["", ["Delivery"]],
    ]);
    expect(set.cards.map((c) => cardTotal(c))).toEqual([800, 620, 0]);
    expect(set.options).toEqual([opt.id]);
  });

  it("puts lines with nobody on them on Roy's card when he is in Titan Team (2026-12-01)", () => {
    const roy: Payee[] = [{ id: M1, name: "Roy", oldName: null, active: true, roles: ["Subcontractor"] }];
    const set = buildCards(quote([opt]), [opt.id], card, null, roy);
    expect(set.cards.map((c) => [c.contractor, c.lines.map((l) => l.description)])).toEqual([
      ["Crew A", ["Install vinyl plank"]],
      ["Crew B", ["Step", "Remove carpet"]],
      ["Roy", ["Delivery"]],
    ]);
  });

  it("puts two options' lines for one contractor on one card", () => {
    const other = option({ name: "Stairs", lines: [line({ section: "Stairs", description: "Riser", qty: 13, unitCostSnap: 12, contractor: "crew a" })] });
    const set = buildCards(quote([opt, other]), [opt.id, other.id], card, null);
    expect(set.cards[0].lines.map((l) => [l.option, l.description])).toEqual([["Vinyl", "Install vinyl plank"], ["Stairs", "Riser"]]);
  });

  it("keeps a contractor's push history across a rebuild", () => {
    const before = buildCards(quote([opt]), [opt.id], card, null);
    const pushed = withPush(before, "c1", { at: "2026-11-04T15:00:00Z", by: "a@example.com", total: 800, sig: "x", file: "f.jpg", camPhotoId: "1" });
    expect(buildCards(quote([opt]), [opt.id], card, pushed).cards[0].pushes).toHaveLength(1);
  });
});

describe("editing", () => {
  const base = (): PayoutSet => buildCards(quote([option({ lines: [line({ qty: 10 }), line({ section: "Removal", description: "Remove tile", qty: 10, unitCostSnap: 1, contractor: "Crew B" })] })]), [], card, null);
  const set0 = (): PayoutSet => {
    const o = option({ lines: [line({ qty: 10 }), line({ section: "Removal", description: "Remove tile", qty: 10, unitCostSnap: 1, contractor: "Crew B" })] });
    return buildCards(quote([o]), [o.id], card, null);
  };

  it("builds nothing with no option picked", () => {
    expect(base().cards).toEqual([]);
  });

  it("edits a rate and shows it changed, and resets it", () => {
    let s = setLine(set0(), "c1", "l1", { rate: 2.5 });
    expect(rateChanged(s.cards[0].lines[0])).toBe(true);
    expect(cardTotal(s.cards[0])).toBe(25);
    s = resetRate(s, "c1", "l1");
    expect(rateChanged(s.cards[0].lines[0])).toBe(false);
  });

  it("adds a typed line and a card, and moves a line between cards", () => {
    let s = addLine(set0(), "c1");
    expect(s.cards[0].lines.at(-1)).toMatchObject({ id: "l3", ref: null, on: true, rate: null, qty: 1 });
    s = addCard(s, { name: "Crew C" });
    expect(s.cards.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
    s = moveLine(s, "l2", "c3");
    expect(s.cards[1].lines).toEqual([]);
    expect(s.cards[2].lines.map((l) => l.description)).toEqual(["Remove tile"]);
  });

  it("refuses a push until the card is complete", () => {
    let s = addLine(set0(), "c1");
    expect(pushProblem(s.cards[0])).toMatch(/description, quantity and rate/);
    s = setLine(s, "c1", "l3", { description: "Move fridge", rate: 40 });
    expect(pushProblem(s.cards[0])).toBeNull();
    expect(pushProblem(setPayee(s, "c1", { name: " " }).cards[0])).toMatch(/Pick who this card is for/);
  });

  it("says when a pushed card has changed since", () => {
    const s = set0();
    expect(pushState(s.cards[0]).kind).toBe("never");
    const pushed = withPush(s, "c1", { at: "t", by: "b", total: 20, sig: cardSig(s.cards[0]), file: "f", camPhotoId: null });
    expect(pushState(pushed.cards[0]).kind).toBe("current");
    // An unticked line doesn't change what the contractor sees until it is ticked.
    expect(pushState(setLine(pushed, "c1", "l1", { rate: 3 }).cards[0]).kind).toBe("changed");
  });
});

describe("the money", () => {
  it("is quantity × rate to the cent, ticked lines only", () => {
    expect(payoutAmount({ qty: 333, rate: 1.333 })).toBe(443.89);
    expect(payoutAmount({ qty: null, rate: 2 })).toBe(0);
    expect(payoutTotal([{ qty: 10, rate: 2, on: true }, { qty: 10, rate: 5, on: false }, { qty: 1, rate: -15, on: true }])).toBe(5);
  });
});

describe("the card as drawn", () => {
  it("lists ticked lines with their figures, grouped by option only when there are two", () => {
    const o = option({ name: "Vinyl", lines: [line({ qty: 400, unitCostSnap: 2 }), line({ section: "Delivery", description: "Delivery", qty: 1, unitCostSnap: 60 })] });
    const set = buildCards(quote([o]), [o.id], card, null);
    const sheet = cardSheet(set.cards[0], { quoteNumber: "Q-1000", projectNumber: "PP-10", customer: "Pat Example", site: "1 Test St, Town", date: "Nov 4, 2026" });
    expect(sheet.ref).toBe("PP-10 · Q-1000");
    expect(sheet.groups).toEqual([{ option: null, lines: [{ description: "Install vinyl plank", detail: "Main floor · 400 sqft × $2.00", amount: "$800.00" }] }]);
    expect(sheet.total).toBe("$800.00");
    expect(sheet.rows[0]).toEqual(["Contractor", "Crew A"]);
    expect(sheet.footer).toMatch(/Labour only/);
  });

  it("names the file and the CompanyCam description from the card", () => {
    expect(cardFileName("Crew A/B", { quoteNumber: "Q-1000", projectNumber: null }, "2026-11-04T15:07:12.000Z")).toBe("Payout - Crew AB - Q-1000 - 2026-11-04 1507.jpg");
    const o = option({ lines: [line({ qty: 10 })] });
    const c = buildCards(quote([o]), [o.id], card, null).cards[0];
    expect(camDescription(c, { quoteNumber: "Q-1000", projectNumber: "PP-10" }, "Sam")).toBe("Payout card: Crew A, $20.00 labour (PP-10). Sent from the quote app by Sam.");
  });
});

describe("storing", () => {
  it("round-trips, and never takes push history from the browser", () => {
    const o = option({ lines: [line({ qty: 10 })] });
    const built = buildCards(quote([o]), [o.id], card, null);
    const stored = withPush(built, "c1", { at: "2026-11-04T15:00:00Z", by: "a@example.com", total: 20, sig: "s", file: "f.jpg", camPhotoId: "9" });
    const raw = serializePayouts(stored, "a@example.com", "2026-11-04T15:00:00Z");
    const back = parsePayouts(raw)!;
    expect(back.cards[0].pushes).toHaveLength(1);
    expect(back.by).toBe("a@example.com");

    const forged = { ...built, cards: built.cards.map((c) => ({ ...c, pushes: [{ at: "x", sig: "y" }, { at: "x2", sig: "y2" }] })) };
    expect(cleanPayouts(forged, back).cards[0].pushes).toEqual(back.cards[0].pushes);
    expect(cleanPayouts(forged, null).cards[0].pushes).toEqual([]);
  });

  it("cleans what the browser sends: bad ids, duplicates, numbers and long text", () => {
    const got = cleanPayouts(
      {
        options: ["recBAD", "recOPTION00000001"],
        cards: [
          { id: "c1", contractor: `  Crew\nA ${"x".repeat(200)}`, note: "line one\r\nline two", lines: [{ id: "l1", description: "Install", qty: "12.5", rate: "abc", on: true }, { id: "l1", description: "dupe" }, { id: "zz" }] },
          { id: "c1", contractor: "dupe card" },
          { id: "drop table" },
        ],
      },
      null,
    );
    expect(got.options).toEqual(["recOPTION00000001"]);
    expect(got.cards).toHaveLength(1);
    expect(got.cards[0].contractor.startsWith("Crew A x")).toBe(true);
    expect(got.cards[0].contractor.length).toBe(80);
    expect(got.cards[0].note).toBe("line one\nline two");
    expect(got.cards[0].lines).toEqual([{ id: "l1", ref: null, option: null, section: "Other", description: "Install", area: "", uom: "", qty: 12.5, rate: null, cardRate: null, on: true }]);
  });

  it("reads text it didn't write as no cards", () => {
    expect(parsePayouts("")).toBeNull();
    expect(parsePayouts("pay Bob 500")).toBeNull();
    expect(parsePayouts('{"v":9,"cards":[]}')).toBeNull();
  });
});

describe("flooring and stairs on one card (2026-11-17)", () => {
  const header = { quoteNumber: "Q-1000", projectNumber: "PP-10", customer: "Pat Example", site: "1 Test St, Town", date: "Nov 17, 2026" };
  const floor = () => option({ name: "Vinyl", scope: "Flooring", lines: [line({ qty: 400, unitCostSnap: 2 })] });
  const stairs = () =>
    option({
      name: "Main stairs",
      scope: "Stairs",
      lines: [
        line({ section: "Stairs", sourceKind: "stair", sourceId: "recSTAIR000000002", description: "Riser", qty: 12, unitCostSnap: 12, contractor: null, uom: "pcs" }),
        line({ section: "Stairs", sourceKind: "manual", description: "Handrail", qty: 1, unitCostSnap: 100, contractor: null, uom: "each" }),
      ],
    });

  it("puts a whole stairs option on one contractor's card with one pick", () => {
    const f = floor();
    const s = stairs();
    const set = buildCards(quote([f, s]), [f.id, s.id], card, null);
    expect(set.cards.map((c) => c.contractor)).toEqual(["Crew A", ""]);
    expect(stairsOptions(set)).toEqual([{ option: "Main stairs", contractor: "", memberId: null }]);
    // No card for Crew B: the unnamed card holding only the stairs is named, and keeps their Titan Team row.
    const b = assignOption(set, "Main stairs", { name: "Crew B", id: M2 });
    expect(b.cards.map((c) => [c.contractor, c.memberId, c.lines.length])).toEqual([["Crew A", undefined, 1], ["Crew B", M2, 2]]);
    // Crew A already has a card: the stairs join it, and the empty card goes.
    const a = assignOption(b, "Main stairs", { name: "crew a" });
    expect(a.cards.map((c) => [c.contractor, c.lines.length])).toEqual([["Crew A", 3]]);
    expect(stairsOptions(a)).toEqual([{ option: "Main stairs", contractor: "Crew A", memberId: null }]);
    expect(assignOption(a, "Main stairs", { name: "  " })).toBe(a);
  });

  it("prints flooring and stairs as their own sections with subtotals and one total", () => {
    const f = floor();
    const s = stairs();
    const set = assignOption(buildCards(quote([f, s]), [f.id, s.id], card, null), "Main stairs", { name: "Crew A" });
    const c = set.cards[0];
    expect(scopeTotals(c)).toEqual({ split: true, flooring: 800, stairs: 244 });
    const sheet = cardSheet(c, header);
    expect(sheet.groups.map((g) => [g.option, g.lines.map((l) => l.description), g.subtotal])).toEqual([
      ["Flooring", ["Install vinyl plank"], "$800.00"],
      ["Stairs", ["Riser", "Handrail"], "$244.00"],
    ]);
    expect(sheet.total).toBe("$1,044.00");
    expect(sheet.totalLabel).toBe("Total payout, flooring and stairs");
  });

  it("keeps a single-scope card as before, and reads old cards' stairs by section", () => {
    const f = floor();
    const sheet = cardSheet(buildCards(quote([f]), [f.id], card, null).cards[0], header);
    expect(sheet.groups[0].subtotal).toBeUndefined();
    expect(sheet.totalLabel).toBe("Total payout");
    const old = { lines: [{ ...line(), id: "l1", ref: null, option: null, section: "Stairs", description: "Step", area: "", uom: "", qty: 2, rate: 10, cardRate: 10, on: true }] };
    expect(scopeTotals(old as never)).toEqual({ split: false, flooring: 0, stairs: 20 });
  });

  it("keeps the scope through a save", () => {
    const f = floor();
    const s = stairs();
    const set = buildCards(quote([f, s]), [f.id, s.id], card, null);
    const back = parsePayouts(serializePayouts(set, "Sam", "2026-11-17T12:00:00.000Z"))!;
    expect(back.cards.flatMap((c) => c.lines.map((l) => l.scope))).toEqual(["Flooring", "Stairs", "Stairs"]);
  });
});

describe("one name: the Titan Team person, picked from a list (2026-11-28)", () => {
  const team: Payee[] = [
    { id: M1, name: "Crew A", oldName: "CREWA", active: true, roles: ["Subcontractor"] },
    { id: M2, name: "Jo Helper", oldName: null, active: false, roles: ["Delivery"] },
    { id: M3, name: "Sam Sales", oldName: null, active: true, roles: ["Sales"] },
    { id: M4, name: "Bin Co", oldName: null, active: false, roles: [] },
  ];

  it("offers anyone active for Delivery (2026-12-01)", () => {
    expect(fitsWork({ active: true, roles: ["Subcontractor"] }, "Delivery")).toBe(true);
    expect(fitsWork({ active: false, roles: ["Delivery"] }, "Delivery")).toBe(false);
    expect(fitsWork({ active: true, roles: ["Subcontractor"] }, "Disposal")).toBe(false);
  });

  it("lists the people a card can go to, active first, staff-only rows left out", () => {
    expect(payeeList(team).map((p) => p.name)).toEqual(["Crew A", "Bin Co", "Jo Helper"]);
  });

  it("finds a card's person by Titan Team row, else Name, else the old Rate Card Name", () => {
    expect(findPayee(team, { memberId: M2, contractor: "anything" })).toMatchObject({ ok: true, payee: { id: M2 } });
    expect(findPayee(team, { contractor: " crew  a " })).toMatchObject({ ok: true, payee: { id: M1 } });
    expect(findPayee(team, { contractor: "crewa" })).toMatchObject({ ok: true, payee: { id: M1 } });
    expect(findPayee(team, { memberId: "ffffffff-ffff-ffff-ffff-ffffffffffff", contractor: "Crew A" })).toEqual({ ok: false, reason: "gone" });
    expect(findPayee([...team, { ...team[0], id: M4 }], { contractor: "Crew A" })).toEqual({ ok: false, reason: "many" });
    expect(payeeProblem(findPayee(team, { contractor: "Typed Guy" }), "Typed Guy")).toMatch(/isn't a Titan Team name/);
  });

  it("links cards to their person; a card never final takes the Titan Team Name, a final one keeps its name", () => {
    const o = option({ lines: [line({ description: "Install", contractor: "CREWA" }), line({ description: "Delivery", section: "Delivery", contractor: "Nobody" })] });
    const built = buildCards(quote([o]), [o.id], card, null, team);
    expect(built.cards.map((c) => [c.contractor, c.memberId])).toEqual([["Crew A", M1], ["Nobody", undefined]]);
    const push = { at: "2026-11-20T12:00:00.000Z", by: "sam@example.com", total: 1, sig: "x", file: "f.jpg", camPhotoId: null };
    const old = { ...built, cards: [{ ...built.cards[0], contractor: "CREWA", memberId: undefined, pushes: [push] }] };
    expect(linkCards(old, team).cards[0]).toMatchObject({ contractor: "CREWA", memberId: M1 });
    // A rebuild keeps that person's history, and the name it went out with.
    expect(buildCards(quote([o]), [o.id], card, old, team).cards[0]).toMatchObject({ contractor: "CREWA", memberId: M1, pushes: [push] });
  });

  it("keeps the Titan Team row through a save, and refuses a made-up one", () => {
    const set = addCard(emptySet(), { name: "Jo Helper", id: M2 });
    expect(parsePayouts(serializePayouts(set, "Sam", "2026-11-28T12:00:00.000Z"))!.cards[0]).toMatchObject({ contractor: "Jo Helper", memberId: M2 });
    const bad = { ...set, cards: [{ ...set.cards[0], memberId: "not-an-id" }] };
    expect(parsePayouts(serializePayouts(bad as PayoutSet, "Sam", "2026-11-28T12:00:00.000Z"))!.cards[0].memberId).toBeUndefined();
  });

  it("moves a line to a person from the list: their card, else a new card for them", () => {
    const o = option({ lines: [line({ description: "Install" }), line({ description: "Baseboard", section: "Moulding" })] });
    const set = buildCards(quote([o]), [o.id], card, null);
    const id = set.cards[0].lines[1].id;
    const made = moveLineTo(set, id, { name: "Jo Helper", id: M2 });
    expect(made.cards.map((c) => [c.contractor, c.memberId, c.lines.map((l) => l.description)])).toEqual([["Crew A", undefined, ["Install"]], ["Jo Helper", M2, ["Baseboard"]]]);
    const back = moveLineTo(made, id, { name: "crew a" });
    expect(back.cards.map((c) => [c.contractor, c.lines.length])).toEqual([["Crew A", 2], ["Jo Helper", 0]]);
    expect(moveLineTo(set, id, { name: " " })).toBe(set);
    expect(moveLineTo(set, "l999", { name: "Jo" })).toBe(set);
  });

  it("picks a person for a card, replacing who it was for", () => {
    const s = setPayee(addCard(emptySet(), { name: "Crew A", id: M1 }), "c1", { name: "Jo Helper", id: M2 });
    expect(s.cards[0]).toMatchObject({ contractor: "Jo Helper", memberId: M2 });
  });

  it("lists the Rate Card names Titan Team doesn't have, the any-contractor rate aside", () => {
    expect(unmatchedRateNames(["Crew A", "All", "CREWA", "Ghost"], team)).toEqual(["CREWA", "Ghost"]);
  });
});

describe("labourRate on a typed line with a material (2026-12-06)", () => {
  it("pays the unit cost less the material typed beside it", () => {
    expect(labourRate(line({ sourceKind: "manual", sourceId: null, costOverride: 1.5, materialCost: 0.5 }), card)).toBe(1);
    expect(labourRate(line({ sourceKind: "manual", sourceId: null, costOverride: 1.5 }), card)).toBe(1.5);
  });
});

describe("duplicateLines: the same work twice on one card (2026-12-11)", () => {
  const pl = (id: string, o: Partial<PayoutLine> = {}): PayoutLine => ({ id, ref: null, option: null, section: "Install", description: "Install vinyl plank", area: "", uom: "sqft", qty: 400, rate: 2, cardRate: 2, on: true, ...o });

  it("flags lines with the same work and a similar quantity", () => {
    const d = duplicateLines({ lines: [pl("l1"), pl("l2", { description: "install  VINYL plank.", qty: 380 }), pl("l3", { description: "Baseboard", uom: "lf", qty: 200 })] });
    expect([...d.keys()].sort()).toEqual(["l1", "l2"]);
    expect(d.get("l1")).toEqual(["l2"]);
  });

  it("leaves apart different quantities, areas, units and unticked lines", () => {
    expect(duplicateLines({ lines: [pl("l1"), pl("l2", { qty: 250 })] }).size).toBe(0);
    expect(duplicateLines({ lines: [pl("l1", { area: "Kitchen" }), pl("l2", { area: "Basement" })] }).size).toBe(0);
    expect(duplicateLines({ lines: [pl("l1"), pl("l2", { uom: "lf" })] }).size).toBe(0);
    expect(duplicateLines({ lines: [pl("l1"), pl("l2", { on: false })] }).size).toBe(0);
    // A small quantity: within one unit counts as close.
    expect(duplicateLines({ lines: [pl("l1", { qty: 2, uom: "" }), pl("l2", { qty: 3, uom: "" })] }).size).toBe(2);
  });

  it("matches a typed line with no area against a quote line", () => {
    expect(duplicateLines({ lines: [pl("l1", { area: "Main floor", ref: "recL00000000000001" }), pl("l2", { area: "" })] }).size).toBe(2);
  });
});

const emptySetFor = (): PayoutSet => ({ v: 1, versionId: null, options: [], cards: [], by: null, at: null });

describe("one card per person (2026-12-11)", () => {
  const ln = (id: string, description = "Install"): PayoutLine => ({ id, ref: null, option: null, section: "Install", description, area: "", uom: "sqft", qty: 10, rate: 2, cardRate: 2, on: true });
  const push = (at: string, sig: string) => ({ at, by: "a", total: 1, sig, file: "f", camPhotoId: null });
  const base = (): PayoutSet => ({
    ...emptySetFor(),
    cards: [
      { id: "c1", contractor: "Crew A", memberId: M1, note: "Top note", lines: [ln("l1")], pushes: [push("2026-12-01T10:00:00Z", "x")] },
      { id: "c2", contractor: "Crew B", memberId: M2, note: "", lines: [ln("l2", "Baseboard")], pushes: [] },
      { id: "c3", contractor: "", note: "", lines: [ln("l3", "Stairs")], pushes: [] },
    ],
  });

  it("picking a name already on a card above folds the card into it", () => {
    const s = setPayeeMerged(base(), "c2", { name: "Crew A", id: M1 });
    expect(s.cards.map((c) => c.id)).toEqual(["c1", "c3"]);
    expect(s.cards[0].lines.map((l) => l.id)).toEqual(["l1", "l2"]);
    expect(s.cards[0].note).toBe("Top note");
    expect(s.cards[0].pushes).toHaveLength(1);
  });

  it("picking a name on a card lower down folds the lower card into the picked one, which is on top", () => {
    const s = setPayeeMerged(base(), "c3", { name: "Crew B", id: M2 });
    expect(s.cards.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(s.cards[1].lines.map((l) => l.id)).toEqual(["l2", "l3"]);
    const up = setPayeeMerged(base(), "c1", { name: "Crew B", id: M2 });
    expect(up.cards.map((c) => c.id)).toEqual(["c1", "c3"]);
    expect(up.cards[0].lines.map((l) => l.id)).toEqual(["l1", "l2"]);
    expect(up.cards[0].contractor).toBe("Crew B");
  });

  it("matches by name when there is no Titan Team row, leaves unnamed cards apart, and keeps push history", () => {
    const s = mergeSamePerson({
      ...emptySetFor(),
      cards: [
        { id: "c1", contractor: "crew a", note: "One", lines: [ln("l1")], pushes: [push("2026-12-02T10:00:00Z", "b")] },
        { id: "c2", contractor: "", note: "", lines: [ln("l2")], pushes: [] },
        { id: "c3", contractor: "", note: "", lines: [ln("l3")], pushes: [] },
        { id: "c4", contractor: "Crew A", note: "Two", lines: [ln("l4")], pushes: [push("2026-12-01T10:00:00Z", "a")] },
      ],
    });
    expect(s.cards.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
    expect(s.cards[0].note).toBe("One\nTwo");
    expect(s.cards[0].pushes.map((p) => p.sig)).toEqual(["a", "b"]);
  });

  it("saving a merge keeps the merged-away card's push history", () => {
    const stored = base();
    stored.cards[1].pushes = [push("2026-12-03T10:00:00Z", "y")];
    const merged = setPayeeMerged(stored, "c2", { name: "Crew A", id: M1 });
    const clean = cleanPayouts(JSON.parse(JSON.stringify(merged)), stored);
    expect(clean.cards[0].pushes.map((p) => p.sig)).toEqual(["x", "y"]);
  });
});
