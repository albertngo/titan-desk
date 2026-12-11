import { describe, expect, it } from "vitest";
import { lineFlags, lineTotal, optionHst, optionTotals } from "../src/lib/calc";
import { OPTION } from "../src/lib/airtable/fields";
import {
  boxText,
  fullBoxes,
  stepBoxes,
  productLine,
  rankProducts,
  unsavedDraftAt,
  renameIds,
  invertIds,
  distinctIds,
  setAllHst,
  setOptionHst,
  addBuiltOption,
  addLine,
  addLines,
  addOption,
  blankQuote,
  bestContractor,
  buildCatalogue,
  compareCrews,
  crewState,
  crewsOf,
  duplicateOption,
  exclusionLine,
  lineFromEntry,
  manualLine,
  materialChoices,
  rateSnap,
  setMaterial,
  setMaterialFigures,
  materialSplit,
  parseNum,
  perStaircase,
  acceptedReason,
  resetAccepted,
  setAcceptedReason,
  removeLine,
  revertLine,
  searchCatalogue,
  showsWaste,
  PRICE_ADJUSTMENT,
  setAcceptedPrice,
  setDiscountAmount,
  setTerms,
  setContractor,
  setNewContractor,
  sameCrew,
  setCrew,
  setServiceLevel,
  updateLine,
  updateOption,
  withCustomerFrom,
  type CardEntry,
} from "../src/lib/editor/model";
import { ACCEPTED_LINE } from "../src/lib/pricing/discounts";
import type { MaterialRow, RateRow, StairRow } from "../src/lib/quotes/types";
import { levelOf } from "../src/lib/pricing/service";
import { cleanEditorQuote, optionFields } from "../src/lib/quotes/savePlan";
import { applyCopies, copiesNeeded, copyFields, existingCopy, newNames, pairKey } from "../src/lib/catalog/contractorCopy";
import { RATE } from "../src/lib/airtable/fields";
import { fitsWork, rolesForWork } from "../src/lib/payout/team";

// INVENTED rates and contractors only: this repo is public.
const R = (o: Partial<RateRow>): RateRow => ({
  id: "recRate0000000000",
  labourType: "Install",
  spec: "CLICK PLANK",
  contractor: "Crew A",
  uom: "sqft",
  rate: 2,
  cost: 1.2,
  minCharge: null,
  defaultWaste: null,
  ...o,
});
const rates: RateRow[] = [
  R({ id: "recRateA000000001", contractor: "Crew A", cost: 1.2 }),
  R({ id: "recRateB000000001", contractor: "Crew B", cost: 1.0 }),
  R({ id: "recRateC000000001", labourType: "Remove", spec: "OLD CARPET", contractor: "Crew A", rate: 0.5, cost: 0.2 }),
  R({ id: "recRateD000000001", labourType: "Disposal", spec: "SMALL BIN", contractor: "Crew C", uom: "flat", rate: 300, cost: 250, minCharge: 300 }),
  R({ id: "recRateE000000001", labourType: "Refinish", spec: "SAND AND COAT", contractor: "Crew D", rate: 3, cost: 1.5 }),
];
const stairs: StairRow[] = [{ id: "recStair000000001", name: "Stair tread", category: "Treads", size: "36in", rate: 90, cost: 40 }];
const cat = buildCatalogue(rates, stairs);
const click = cat.find((e) => e.key === "Install|CLICK PLANK") as Extract<CardEntry, { kind: "rate" }>;

describe("catalogue", () => {
  it("groups contractors under one entry, cheapest first", () => {
    expect(click.contractors.map((c) => c.name)).toEqual(["Crew B", "Crew A"]);
    expect(bestContractor(click).name).toBe("Crew B");
    // Roy, when he has a row for the work, whatever it costs (Albert, 2026-12-01).
    const withRoy = buildCatalogue([...rates, R({ id: "recRateRoy0000001", contractor: "Roy", cost: 1.5 })], stairs).find((e) => e.key === "Install|CLICK PLANK") as Extract<CardEntry, { kind: "rate" }>;
    expect(bestContractor(withRoy).name).toBe("Roy");
    // Disposal goes to John (APS) when he has a row (2026-12-01).
    const bins = buildCatalogue([R({ id: "recRateBinA000001", labourType: "Disposal", spec: "BIN", contractor: "Bin Co", uom: "flat", cost: 200 }), R({ id: "recRateBinJ000001", labourType: "Disposal", spec: "BIN", contractor: "John - APS Disposal", uom: "flat", cost: 400 })], []).find((e) => e.key === "Disposal|BIN") as Extract<CardEntry, { kind: "rate" }>;
    expect(bestContractor(bins).name).toBe("John - APS Disposal");
    expect(cat.filter((e) => e.kind === "rate")).toHaveLength(4);
  });

  it("ranks the section's own work first and needs every word", () => {
    expect(searchCatalogue(cat, "", "Removal")[0].key).toBe("Remove|OLD CARPET");
    // Install is the main work: install and refinish entries both rank ahead of removal and disposal.
    expect(searchCatalogue(cat, "", "Install").slice(0, 2).map((e) => e.key).sort()).toEqual(["Install|CLICK PLANK", "Refinish|SAND AND COAT"]);
    expect(searchCatalogue(cat, "click plank", "Removal", 40, true).map((e) => e.key)).toEqual(["Install|CLICK PLANK"]);
    expect(searchCatalogue(cat, "click carpet", "Install")).toEqual([]);
    // Stair items are offered in the Stairs section only (2026-10-18).
    expect(searchCatalogue(cat, "", "Install").some((e) => e.kind === "stair")).toBe(false);
    expect(searchCatalogue(cat, "", "Stairs").some((e) => e.kind === "stair")).toBe(true);
  });

  it("shows only the section's own work unless the whole card is asked for (2026-10-27)", () => {
    expect(searchCatalogue(cat, "", "Removal").map((e) => e.key)).toEqual(["Remove|OLD CARPET"]);
    expect(searchCatalogue(cat, "", "Disposal").map((e) => e.key)).toEqual(["Disposal|SMALL BIN"]);
    expect(searchCatalogue(cat, "", "Install").map((e) => e.key).sort()).toEqual(["Install|CLICK PLANK", "Refinish|SAND AND COAT"]);
    expect(searchCatalogue(cat, "", "Stairs").every((e) => e.kind === "stair")).toBe(true);
    expect(searchCatalogue(cat, "click plank", "Removal")).toEqual([]);
    // The whole card: the section's own work still first, stair items still only under Stairs.
    const wide = searchCatalogue(cat, "", "Removal", 40, true);
    expect(wide[0].key).toBe("Remove|OLD CARPET");
    expect(wide).toHaveLength(4);
    // Private has no work of its own, so it always lists the whole card.
    expect(searchCatalogue(cat, "", "Private")).toHaveLength(4);
  });

  it("offers waste on Materials lines only (2026-10-27)", () => {
    expect(showsWaste({ section: "Materials", waste: null })).toBe(true);
    expect(showsWaste({ section: "Install", waste: null })).toBe(false);
    // A line saved with waste before then keeps its box, so it can be cleared.
    expect(showsWaste({ section: "Install", waste: 0.1 })).toBe(true);
    expect(lineFromEntry(click, "Install").waste).toBeNull();
  });

  it("puts the quick form's waste on a Materials line from the card (2026-11-20)", () => {
    const mats = buildCatalogue(
      [
        R({ id: "recRateM000000001", labourType: "Material", spec: "Engineered" }),
        R({ id: "recRateM000000002", labourType: "Material", spec: "Porcelain Tile" }),
        R({ id: "recRateM000000003", labourType: "Material", spec: "Vinyl", defaultWaste: 0.05 }),
        R({ id: "recRateM000000004", labourType: "Material", spec: "Pallet fee", uom: "flat" }),
      ],
      [],
    ) as Extract<CardEntry, { kind: "rate" }>[];
    const waste = (spec: string) => lineFromEntry(mats.find((e) => e.spec === spec)!, "Materials").waste;
    expect(waste("Engineered")).toBe(0.1);
    expect(waste("Porcelain Tile")).toBe(0.15);
    // The Rate Card's own Default Waste still wins when it is set.
    expect(waste("Vinyl")).toBe(0.05);
    expect(waste("Pallet fee")).toBeNull();
  });
});

describe("lines", () => {
  it("prices a card line from the cheapest contractor, linked to its rate row", () => {
    const l = lineFromEntry(click, "Install");
    expect([l.contractor, l.unitPriceSnap, l.unitCostSnap, l.sourceId, l.hasSource]).toEqual(["Crew B", 2, 1.0, "recRateB000000001", true]);
    expect(l.description).toBe("Install | CLICK PLANK");
    expect(l.lineType).toBe("Install");
  });

  it("switching contractor moves the card rate and cost but keeps an override", () => {
    let q = blankQuote();
    const opt = q.options[0].id;
    const l = { ...lineFromEntry(click, "Install"), qty: 100, unitPrice: 1.8 };
    q = addLine(q, opt, l);
    q = setContractor(q, opt, l.id, "Crew A", cat);
    const after = q.options[0].lines[0];
    expect([after.contractor, after.unitCostSnap, after.unitPrice, after.sourceId]).toEqual(["Crew A", 1.2, 1.8, "recRateA000000001"]);
    expect(lineTotal(after)).toBe(180);
    expect(lineFlags(after)).toContain("OVR");
  });

  it("reverting clears both overrides and the OVR flag", () => {
    let q = blankQuote();
    const opt = q.options[0].id;
    const l = { ...lineFromEntry(click, "Install"), qty: 10, unitPrice: 9, costOverride: 5 };
    q = revertLine(addLine(q, opt, l), opt, l.id);
    const after = q.options[0].lines[0];
    expect([after.unitPrice, after.costOverride]).toEqual([null, null]);
    expect(lineFlags(after)).toEqual([]);
  });

  it("adds several lines at once, in place of the ones they replace (the stair builder, 2026-10-20)", () => {
    let q = blankQuote();
    const opt = q.options[0].id;
    const preset = { ...manualLine("Stairs", "Preset staircase"), id: "line_preset", unitPrice: 4000 };
    q = addLine(q, opt, preset);
    const pieces = [lineFromEntry(cat.find((e) => e.kind === "stair")!, "Stairs"), manualLine("Stairs", "Handrail")];
    q = addLines(q, opt, pieces, ["line_preset"]);
    expect(q.options[0].lines.map((l) => l.description)).toEqual([pieces[0].description, "Handrail"]);
    expect(addLines(q, opt, [], ["nothing"]).options[0].lines).toHaveLength(2);
  });

  it("stair items take their own Unit (2026-11-04), none for the number alone; manual lines have no source", () => {
    const s = lineFromEntry(cat.find((e) => e.kind === "stair")!, "Stairs");
    // The fixture item has no Unit: the number alone, never the old "piece".
    expect([s.uom, s.unitPriceSnap, s.sourceKind]).toEqual([null, 90, "stair"]);
    const steps = buildCatalogue([], [{ ...stairs[0], unit: "steps" }]).find((e) => e.kind === "stair")!;
    expect(lineFromEntry(steps, "Stairs").uom).toBe("steps");
    const m = { ...manualLine("Delivery", "Delivery"), qty: 1, unitPrice: 200, costOverride: 100 };
    expect(m.uom).toBe("flat");
    expect(lineFlags(m)).toEqual(["NOSRC"]);
  });

  it("every new line starts at 1 (2026-11-06; per-staircase items since 2026-11-04), a typed line too, an exclusion never", () => {
    const card = buildCatalogue([], [
      { id: "recStair000000002", name: "Stringers Paint White (per staircase)", category: "stringer", size: null, rate: 100, cost: 50 },
      { id: "recStair000000003", name: "Plain riser", category: "riser", size: null, rate: 20, cost: 10 },
    ]);
    const [white, riser] = ["recStair000000002", "recStair000000003"].map((id) => card.find((e) => e.kind === "stair" && e.recordId === id)!);
    expect(lineFromEntry(white, "Stairs").qty).toBe(1);
    expect(lineTotal(lineFromEntry(white, "Stairs"))).toBe(100);
    expect(lineFromEntry(riser, "Stairs").qty).toBe(1);
    expect(manualLine("Other", "Haul away the piano").qty).toBe(1);
    expect(manualLine("Exclusions", "Painting").qty).toBeNull();
    expect(exclusionLine("Appliances by others").qty).toBeNull();
    expect([perStaircase("Stringers Oak Skin, Glue and Stain (per staircase)"), perStaircase("Post (PER  Staircase)"), perStaircase("Staircase landing")]).toEqual([true, true, false]);
  });

  it("exclusions are text only and never priced", () => {
    const x = exclusionLine("Appliances by others");
    expect([x.section, x.lineType, lineTotal(x)]).toEqual(["Exclusions", "Note", null]);
  });
});

describe("options", () => {
  it("an option from the quick form joins at the end, not recommended, with its own line ids (2026-10-31)", () => {
    const q = blankQuote();
    const l = { ...lineFromEntry(click, "Install"), id: "line_quick_1", qty: 100 };
    const next = addBuiltOption(addBuiltOption(q, { name: "Install Hardwood", description: "", lines: [l] }), { name: "Install Tiles", description: "Main stairs", lines: [l] });
    expect(next.options.map((o) => o.name)).toEqual([...q.options.map((o) => o.name), "Install Hardwood", "Install Tiles"]);
    const [a, b] = next.options.slice(-2);
    expect([a.recommended, b.description]).toEqual([false, "Main stairs"]);
    expect(a.lines[0].id).not.toBe(b.lines[0].id);
    expect(a.lines[0].qty).toBe(100);
  });

  it("a duplicate is fully independent of the original", () => {
    let q = blankQuote();
    const a = q.options[0].id;
    const l = { ...lineFromEntry(click, "Install"), qty: 100 };
    q = addLine(q, a, l);
    q = duplicateOption(q, a);
    const b = q.options[1];
    expect(b.lines[0].id).not.toBe(l.id);
    q = updateLine(q, b.id, b.lines[0].id, { qty: 500 });
    expect(q.options[0].lines[0].qty).toBe(100);
    expect(q.options[1].lines[0].qty).toBe(500);
    q = removeLine(q, b.id, q.options[1].lines[0].id);
    expect(q.options[0].lines).toHaveLength(1);
  });

  it("only one option is recommended at a time", () => {
    let q = addOption(blankQuote());
    q = updateOption(q, q.options[0].id, { recommended: true });
    q = updateOption(q, q.options[1].id, { recommended: true });
    expect(q.options.map((o) => o.recommended)).toEqual([false, true]);
  });

  it("totals come from the same maths as the read-only view", () => {
    let q = blankQuote();
    const opt = q.options[0].id;
    q = addLine(q, opt, { ...lineFromEntry(click, "Install"), qty: 100 });
    q = { ...q, discountRate: 0.1 };
    const t = optionTotals(q.options[0].lines, q.discountRate, q.showHst);
    expect([t.preDiscount, t.discount, t.subtotal, t.cost]).toEqual([200, -20, 180, 100]);
  });
});

describe("parseNum", () => {
  it("treats blank as 'use the card' and ignores $ and commas", () => {
    expect(parseNum("")).toBeNull();
    expect(parseNum("  ")).toBeNull();
    expect(parseNum("$1,250.50")).toBe(1250.5);
    expect(parseNum("abc")).toBeNull();
    expect(parseNum("0")).toBe(0);
  });
});

describe("customer and site", () => {
  it("a restored draft keeps its work but shows today's customer and address", () => {
    let draft = blankQuote();
    draft = { ...draft, customerName: "Doe, Jane", siteAddress: "1 Old Rd", siteCity: "Oldtown", discountRate: 0.05 };
    draft = addLine(draft, draft.options[0].id, { ...lineFromEntry(click, "Install"), qty: 10 });
    const now = { ...blankQuote(), customerName: "Doe, Jane", siteAddress: "12 Example St", siteCity: "Oakville", ghlContactId: "conAAA111111", addressStatus: "Confirmed" };
    const merged = withCustomerFrom(draft, now);
    expect([merged.siteAddress, merged.siteCity, merged.ghlContactId, merged.addressStatus]).toEqual(["12 Example St", "Oakville", "conAAA111111", "Confirmed"]);
    expect([merged.discountRate, merged.options[0].lines.length]).toEqual([0.05, 1]);
  });
});

describe("service level (Premium = labour +15%)", () => {
  const removal = cat.find((e) => e.key === "Remove|OLD CARPET")!;
  const bin = cat.find((e) => e.key === "Disposal|SMALL BIN")!;
  const stair = cat.find((e) => e.kind === "stair")!;

  function premiumReady() {
    let q = blankQuote();
    const opt = q.options[0].id;
    for (const l of [
      { ...lineFromEntry(click, "Install"), qty: 100 },
      { ...lineFromEntry(removal, "Removal"), qty: 100 },
      { ...lineFromEntry(bin, "Disposal"), qty: 1 },
      { ...lineFromEntry(stair, "Install"), qty: 10 },
      { ...manualLine("Delivery", "Delivery"), qty: 1, unitPrice: 200 },
    ])
      q = addLine(q, opt, l);
    return { q, opt };
  }

  it("new options are Standard", () => {
    expect(blankQuote().options[0].serviceLevel).toBe("Standard");
    expect(levelOf({})).toBe("Standard");
  });

  it("prices labour at the card +15% and leaves cost, disposal and typed lines alone", () => {
    const { q, opt } = premiumReady();
    const { quote, notRepriced } = setServiceLevel(q, opt, "Premium", cat);
    const [install, remove, disposal, tread, delivery] = quote.options[0].lines;
    expect(quote.options[0].serviceLevel).toBe("Premium");
    expect(notRepriced).toEqual([]);
    expect([install.unitPriceSnap, install.unitCostSnap]).toEqual([2.3, 1.0]); // 2 × 1.15, cost unchanged
    expect(remove.unitPriceSnap).toBe(0.58); // 0.5 × 1.15 = 0.575 → 0.58
    expect(tread.unitPriceSnap).toBe(103.5);
    expect(disposal.unitPriceSnap).toBe(300);
    expect(delivery.unitPrice).toBe(200);
    // Margin goes up by exactly the markup: price up, cost the same.
    const std = optionTotals(q.options[0].lines, 0, false);
    const prem = optionTotals(quote.options[0].lines, 0, false);
    expect(prem.cost).toBe(std.cost);
    expect(prem.preDiscount).toBe(230 + 58 + 300 + 1035 + 200);
  });

  it("goes back to Standard exactly, and never touches a typed price", () => {
    const { q, opt } = premiumReady();
    const typed = updateLine(q, opt, q.options[0].lines[0].id, { unitPrice: 2.75 });
    const prem = setServiceLevel(typed, opt, "Premium", cat).quote;
    expect(prem.options[0].lines[0].unitPrice).toBe(2.75);
    const back = setServiceLevel(prem, opt, "Standard", cat).quote;
    expect(back.options[0].lines.map((l) => l.unitPriceSnap)).toEqual(q.options[0].lines.map((l) => l.unitPriceSnap));
  });

  it("lines added to, or re-crewed on, a Premium option are priced at Premium", () => {
    const start = premiumReady();
    let q = start.q;
    const opt = start.opt;
    q = setServiceLevel(q, opt, "Premium", cat).quote;
    const added = lineFromEntry(click, "Install", "Crew A", levelOf(q.options[0]));
    expect(added.unitPriceSnap).toBe(2.3);
    q = setContractor(q, opt, q.options[0].lines[0].id, "Crew A", cat);
    expect([q.options[0].lines[0].unitPriceSnap, q.options[0].lines[0].unitCostSnap]).toEqual([2.3, 1.2]);
  });

  it("says which lines it could not re-price because their card row is gone", () => {
    const { q, opt } = premiumReady();
    const gone = cat.filter((e) => e.key !== "Remove|OLD CARPET");
    const { quote, notRepriced } = setServiceLevel(q, opt, "Premium", gone);
    expect(notRepriced.map((l) => l.description)).toEqual(["Remove | OLD CARPET"]);
    expect(quote.options[0].lines[1].unitPriceSnap).toBe(0.5);
  });

  it("is kept on duplicate and saved as Standard or Premium only", () => {
    const start = premiumReady();
    let q = start.q;
    const opt = start.opt;
    q = setServiceLevel(q, opt, "Premium", cat).quote;
    q = duplicateOption(q, opt);
    expect(q.options[1].serviceLevel).toBe("Premium");
    const clean = cleanEditorQuote({ options: [{ name: "A", serviceLevel: "Gold", lines: [] }, { name: "B", serviceLevel: "Premium", lines: [] }] });
    expect(clean.options.map((o) => o.serviceLevel)).toEqual(["Standard", "Premium"]);
  });
});

describe("crew per option (pick a contractor for the whole option)", () => {
  // Invented: Crew A and Crew B both do click plank and old-carpet removal; only Crew A does the
  // tile removal; the bin is a shared row (one contractor), and so is the refinish.
  const crewRates: RateRow[] = [
    ...rates,
    R({ id: "recRateF000000001", labourType: "Remove", spec: "OLD CARPET", contractor: "Crew B", rate: 0.5, cost: 0.3 }),
    R({ id: "recRateG000000001", labourType: "Remove", spec: "TILE", contractor: "Crew A", rate: 4, cost: 2 }),
    R({ id: "recRateH000000001", labourType: "Remove", spec: "TILE", contractor: "Crew E", rate: 4, cost: 2.5 }),
  ];
  const cc = buildCatalogue(crewRates, stairs);
  const get = (key: string) => cc.find((e) => e.key === key)!;

  function job() {
    let q = blankQuote();
    const opt = q.options[0].id;
    for (const l of [
      { ...lineFromEntry(get("Install|CLICK PLANK"), "Install"), qty: 100 }, // cheapest: Crew B
      { ...lineFromEntry(get("Remove|OLD CARPET"), "Removal"), qty: 100 }, // cheapest: Crew A
      { ...lineFromEntry(get("Remove|TILE"), "Removal"), qty: 50 }, // Crew A or Crew E
      { ...lineFromEntry(get("Disposal|SMALL BIN"), "Disposal"), qty: 1 }, // Crew C only
      { ...manualLine("Delivery", "Delivery"), qty: 1, unitPrice: 200 },
    ])
      q = addLine(q, opt, l);
    return { q, opt };
  }
  const who = (q: ReturnType<typeof blankQuote>) => q.options[0].lines.map((l) => l.contractor);

  it("lists as crews only contractors there is a choice of, most work first; no names in code", () => {
    expect(crewsOf(cc).map((c) => [c.name, c.covers])).toEqual([["Crew A", 3], ["Crew B", 2], ["Crew E", 1]]);
  });

  it("moves every line the crew can do, leaves shared rows and typed lines alone", () => {
    const { q, opt } = job();
    const r = setCrew(q, opt, "Crew B", cc);
    expect(r.quote.options[0].crew).toBe("Crew B");
    expect(who(r.quote)).toEqual(["Crew B", "Crew B", "Crew A", "Crew C", null]);
    expect(r.cannot.map((l) => l.description)).toEqual(["Remove | TILE"]);
    expect(r.quote.options[0].lines[1].unitCostSnap).toBe(0.3); // Crew B's cost for the removal
    expect(r.quote.options[0].lines[4].unitPrice).toBe(200);
  });

  it("keeps a line set by hand when the crew changes, and can send it back", () => {
    const { q, opt } = job();
    let x = setCrew(q, opt, "Crew A", cc).quote;
    const install = x.options[0].lines[0].id;
    x = setContractor(x, opt, install, "Crew B", cc); // one line by hand
    expect(crewState(x.options[0].lines[0], "Crew A", cc)).toBe("hand");
    const r = setCrew(x, opt, "Crew B", cc);
    expect(r.kept).toEqual([]); // it was Crew B by hand; Crew B is now the crew
    const back = setCrew(r.quote, opt, "Crew A", cc);
    expect(who(back.quote)).toEqual(["Crew A", "Crew A", "Crew A", "Crew C", null]);
    // Set by hand under Crew A, then switch to Crew E: the hand-set line stays.
    let y = setContractor(back.quote, opt, install, "Crew B", cc);
    const toE = setCrew(y, opt, "Crew E", cc);
    expect(toE.kept.map((l) => l.id)).toEqual([install]);
    expect(who(toE.quote)).toEqual(["Crew B", "Crew A", "Crew E", "Crew C", null]);
    y = setContractor(toE.quote, opt, install, "Crew E", cc); // no Crew E rate: nothing changes
    expect(y.options[0].lines[0].contractor).toBe("Crew B");
  });

  it("never changes a typed price or cost, and prices at the option's level", () => {
    const start = job();
    let q = start.q;
    const opt = start.opt;
    q = setServiceLevel(q, opt, "Premium", cc).quote;
    q = updateLine(q, opt, q.options[0].lines[0].id, { unitPrice: 2.75, costOverride: 0.9 });
    const r = setCrew(q, opt, "Crew A", cc).quote.options[0].lines[0];
    expect([r.contractor, r.unitPrice, r.costOverride, r.unitCostSnap, r.unitPriceSnap]).toEqual(["Crew A", 2.75, 0.9, 1.2, 2.3]);
  });

  it("clearing the crew leaves every line where it is", () => {
    const { q, opt } = job();
    const a = setCrew(q, opt, "Crew A", cc).quote;
    const none = setCrew(a, opt, null, cc).quote;
    expect(none.options[0].crew).toBeNull();
    expect(who(none)).toEqual(who(a));
  });

  it("compares the option's cost per crew; the price moves only where the card prices crews differently", () => {
    const { q, opt } = job();
    const cmp = Object.fromEntries(compareCrews(q, opt, cc).map((c) => [c.name, c]));
    // Crew A: 100×1.2 + 100×0.2 + 50×2 + 250 = 490 · Crew B: 100×1.0 + 100×0.3 + 50×2 (A stays) + 250 = 480
    expect(cmp["Crew A"].cost).toBe(490);
    expect(cmp["Crew B"].cost).toBe(480);
    expect([cmp["Crew A"].cannot, cmp["Crew B"].cannot, cmp["Crew E"].cannot]).toEqual([0, 1, 2]);
    expect(setCrew(q, opt, "Crew A", cc).quote.options[0].lines.map((l) => l.unitPriceSnap)).toEqual(q.options[0].lines.map((l) => l.unitPriceSnap));
  });

  it("new lines go to the crew; the crew is kept on duplicate and saved as text", () => {
    const start = job();
    let q = start.q;
    const opt = start.opt;
    q = setCrew(q, opt, "Crew A", cc).quote;
    expect(lineFromEntry(get("Install|CLICK PLANK"), "Install", q.options[0].crew ?? undefined).contractor).toBe("Crew A");
    q = duplicateOption(q, opt);
    expect(q.options[1].crew).toBe("Crew A");
    const clean = cleanEditorQuote({ options: [{ name: "A", crew: "  Crew A ", lines: [] }, { name: "B", crew: 7, lines: [] }] });
    expect(clean.options.map((o) => o.crew)).toEqual(["Crew A", null]);
  });
});

describe("swappable material on a Rate Card line (one line, material named)", () => {
  // Invented: full-coverage glue install. Crew A's row is $4.00 / cost $3.00 of labour; Glue One
  // (price $1.00, cost $0.80) is its default. Glue Two is dearer, Glue Three has no price yet (not offered).
  const mats: MaterialRow[] = [
    { id: "recMat00000000001", name: "Glue One", group: "Full glue", cost: 0.8, price: 1 },
    { id: "recMat00000000002", name: "Glue Two", group: "Full glue", cost: 1.5, price: 2 },
    { id: "recMat00000000003", name: "Glue Three", group: "Full glue", cost: 1, price: null },
    { id: "recMat00000000004", name: "Board", group: "Subfloor", cost: 2, price: 3 },
  ];
  const glueRates: RateRow[] = [
    R({ id: "recRateM000000001", spec: "FULL GLUE", contractor: "Crew A", rate: 4, cost: 3, materialGroup: "Full glue", defaultMaterialId: "recMat00000000001" }),
    R({ id: "recRateM000000002", spec: "FULL GLUE", contractor: "Crew B", rate: 4, cost: 2.6, materialGroup: "Full glue", defaultMaterialId: "recMat00000000001" }),
    R({ id: "recRateM000000003", spec: "NO GROUP", contractor: "Crew A", rate: 2, cost: 1 }),
    // Misconfigured: the default has no price, so no material is offered.
    R({ id: "recRateM000000004", spec: "BAD", contractor: "Crew A", rate: 0.5, cost: 0.4, materialGroup: "Full glue", defaultMaterialId: "recMat00000000003" }),
  ];
  const mc = buildCatalogue(glueRates, [], mats);
  const glue = mc.find((e) => e.key === "Install|FULL GLUE") as Extract<CardEntry, { kind: "rate" }>;

  function withGlue(level?: "Premium") {
    let q = blankQuote();
    const opt = q.options[0].id;
    // The glue is picked by hand (never a default, 2026-11-06): Glue One, as the old default was.
    q = addLine(q, opt, { ...lineFromEntry(glue, "Install", "Crew A", level, "recMat00000000001"), qty: 100 });
    return { q, opt, id: q.options[0].lines[0].id };
  }

  it("offers only priced materials in the group, and nothing on a misconfigured row", () => {
    const a = glue.contractors.find((c) => c.name === "Crew A")!;
    expect(a.material!.choices.map((m) => m.name)).toEqual(["Glue One", "Glue Two"]);
    expect(mc.find((e) => e.key === "Install|BAD")!.kind === "rate" && (mc.find((e) => e.key === "Install|BAD") as typeof glue).contractors[0].material).toBeNull();
  });

  it("a new line is the row's labour plus the material picked, named with it (2026-10-28)", () => {
    const { q } = withGlue();
    const l = q.options[0].lines[0];
    expect([l.unitPriceSnap, l.unitCostSnap, l.materialId, l.description]).toEqual([5, 3.8, "recMat00000000001", "Install | FULL GLUE · Glue: Glue One"]);
  });

  it("never picks a material for you: labour alone, flagged, until one is picked (2026-11-06)", () => {
    const l = lineFromEntry(glue, "Install", "Crew A");
    expect([l.unitPriceSnap, l.unitCostSnap, l.materialId, l.description]).toEqual([4, 3, null, "Install | FULL GLUE"]);
    expect(materialChoices(l, mc)).toMatchObject({ current: null, missing: true });
    expect(materialSplit(l, mc, "Standard")).toBeNull();
    const b0 = blankQuote();
    const q0 = addLine(b0, b0.options[0].id, l);
    const picked = setMaterial(q0, q0.options[0].id, q0.options[0].lines[0].id, "recMat00000000002", mc).options[0].lines[0];
    expect([picked.unitPriceSnap, picked.materialId]).toEqual([6, "recMat00000000002"]);
    expect(materialChoices(picked, mc).missing).toBe(false);
  });

  it("swapping changes price and cost by the difference, and back again exactly", () => {
    const { q, opt, id } = withGlue();
    const two = setMaterial(q, opt, id, "recMat00000000002", mc);
    const l = two.options[0].lines[0];
    expect([l.unitPriceSnap, l.unitCostSnap, l.description]).toEqual([6, 4.5, "Install | FULL GLUE · Glue: Glue Two"]);
    const back = setMaterial(two, opt, id, "recMat00000000001", mc).options[0].lines[0];
    expect([back.unitPriceSnap, back.unitCostSnap]).toEqual([5, 3.8]);
    // Not in the group, or not priced: nothing happens.
    expect(setMaterial(q, opt, id, "recMat00000000004", mc)).toEqual(q);
    expect(setMaterial(q, opt, id, "recMat00000000003", mc)).toEqual(q);
  });

  it("Premium marks up the labour only, never the material", () => {
    const { q, opt, id } = withGlue("Premium");
    expect(q.options[0].lines[0].unitPriceSnap).toBe(5.6); // 4 × 1.15 + 1
    const two = setMaterial({ ...q, options: [{ ...q.options[0], serviceLevel: "Premium" }] }, opt, id, "recMat00000000002", mc);
    expect(two.options[0].lines[0].unitPriceSnap).toBe(6.6); // 4.6 + 2
    const std = setServiceLevel(two, opt, "Standard", mc).quote.options[0].lines[0];
    expect(std.unitPriceSnap).toBe(6);
    // A row with no material is marked up whole, as before.
    const plain = mc.find((e) => e.key === "Install|NO GROUP") as typeof glue;
    expect(rateSnap(plain, plain.contractors[0], null, "Premium").price).toBe(2.3);
  });

  it("keeps the material when the contractor or crew changes, at the new contractor's labour cost", () => {
    const { q, opt, id } = withGlue();
    const two = setMaterial(q, opt, id, "recMat00000000002", mc);
    const b = setContractor(two, opt, id, "Crew B", mc).options[0].lines[0];
    expect([b.contractor, b.materialId, b.unitPriceSnap, b.unitCostSnap]).toEqual(["Crew B", "recMat00000000002", 6, 4.1]); // 2.6 + 1.5
    const crewB = setCrew(two, opt, "Crew B", mc).quote.options[0].lines[0];
    expect(crewB.unitCostSnap).toBe(4.1);
  });

  it("never changes a typed price, and says what the line can be swapped between", () => {
    const { q, opt, id } = withGlue();
    const typed = updateLine(q, opt, id, { unitPrice: 4.25 });
    expect(setMaterial(typed, opt, id, "recMat00000000002", mc).options[0].lines[0].unitPrice).toBe(4.25);
    const c = materialChoices(q.options[0].lines[0], mc);
    expect([c.choices.length, c.current?.name, c.base?.name]).toEqual([2, "Glue One", "Glue One"]);
  });

  it("the material's own price and cost can be typed on top of the labour (2026-10-28)", () => {
    const { q, opt, id } = withGlue();
    const l0 = q.options[0].lines[0];
    expect(materialSplit(l0, mc, "Standard")).toEqual({ labourPrice: 4, labourCost: 3, cardPrice: 1, cardCost: 0.8, price: null, cost: null, methodPrice: null, methodCost: null, unitPrice: 5, unitCost: 3.8 });
    const typed = setMaterialFigures(q, opt, id, { price: 1.6, cost: 1.1 }, mc);
    const l = typed.options[0].lines[0];
    expect([l.unitPrice, l.costOverride]).toEqual([5.6, 4.1]);
    expect(materialSplit(l, mc, "Standard")).toMatchObject({ price: 1.6, cost: 1.1 });
    // Blank goes back to the card; a line with no material has no split.
    const back = setMaterialFigures(typed, opt, id, { price: null }, mc).options[0].lines[0];
    expect([back.unitPrice, back.costOverride]).toEqual([null, 4.1]);
    const plain = lineFromEntry(mc.find((e) => e.key === "Install|NO GROUP")!, "Install");
    expect(materialSplit(plain, mc, "Standard")).toBeNull();
    // Premium: the labour carries the markup, the typed material does not.
    const { q: pq, opt: po, id: pid } = withGlue("Premium");
    const pq2 = { ...pq, options: [{ ...pq.options[0], serviceLevel: "Premium" as const }] };
    expect(setMaterialFigures(pq2, po, pid, { price: 2 }, mc).options[0].lines[0].unitPrice).toBe(6.6);
  });

  it("the method and the glue are each typed, and the unit is their sum (2026-11-06)", () => {
    const { q, opt, id } = withGlue();
    // Method typed: the glue stays the card's, the unit is method + glue.
    const m1 = setMaterialFigures(q, opt, id, { methodPrice: 4.5 }, mc);
    let l = m1.options[0].lines[0];
    expect([l.unitPrice, l.materialPrice]).toEqual([5.5, 1]);
    expect(materialSplit(l, mc, "Standard")).toMatchObject({ methodPrice: 4.5, price: 1, unitPrice: 5.5 });
    // Then the glue typed too: the method stays as typed.
    l = setMaterialFigures(m1, opt, id, { price: 1.25 }, mc).options[0].lines[0];
    expect([l.unitPrice, l.materialPrice]).toEqual([5.75, 1.25]);
    expect(materialSplit(l, mc, "Standard")).toMatchObject({ methodPrice: 4.5, price: 1.25, unitPrice: 5.75 });
    // Cost works the same way, and the line's cost is the sum.
    const c = setMaterialFigures(q, opt, id, { methodCost: 2.5, cost: 0.5 }, mc).options[0].lines[0];
    expect([c.costOverride, c.materialCost]).toEqual([3, 0.5]);
    // Both parts back to the card: no override at all.
    const back = setMaterialFigures(setMaterialFigures(m1, opt, id, { price: 1.25 }, mc), opt, id, { methodPrice: null, price: null }, mc).options[0].lines[0];
    expect([back.unitPrice, back.materialPrice]).toEqual([null, undefined]);
    // A new glue comes in at its card price; the typed method stays.
    const swapped = setMaterial(setMaterialFigures(m1, opt, id, { price: 1.25 }, mc), opt, id, "recMat00000000002", mc).options[0].lines[0];
    expect([swapped.unitPrice, swapped.materialPrice, swapped.materialId]).toEqual([6.5, 2, "recMat00000000002"]);
    // Back to the card clears everything typed.
    const rev = revertLine(m1, opt, id).options[0].lines[0];
    expect([rev.unitPrice, rev.materialPrice, rev.costOverride]).toEqual([null, undefined, null]);
  });

  it("saves the glue's typed figures beside the line's, and only on lines that have them", () => {
    const clean = cleanEditorQuote({ options: [{ name: "A", lines: [
      { sourceKind: "rate", sourceId: "recRateM000000001", materialId: "recMat00000000001", unitPrice: 5.5, materialPrice: 1 },
      { sourceKind: "rate", sourceId: "recRateM000000001", materialId: "recMat00000000001" },
    ] }] });
    expect(clean.options[0].lines.map((l) => l.materialPrice)).toEqual([1, undefined]);
    expect(JSON.stringify(clean.options[0].lines[1])).not.toContain("materialPrice");
  });

  it("is saved as a link on Rate Card lines only", () => {
    const clean = cleanEditorQuote({
      options: [{ name: "A", lines: [
        { sourceKind: "rate", sourceId: "recRateM000000001", materialId: "recMat00000000002" },
        { sourceKind: "manual", materialId: "recMat00000000002" },
      ] }],
    });
    expect(clean.options[0].lines.map((l) => l.materialId)).toEqual(["recMat00000000002", null]);
  });
});

describe("accepted price (2026-10-22)", () => {
  // INVENTED numbers: list price 1,000 from one hand-typed line.
  const withWork = () => {
    const q = addOption(blankQuote());
    const id = q.options[0].id;
    return { id, q: addLine(q, id, { ...manualLine("Install", "Work"), qty: 100, unitPrice: 10 }) };
  };

  it("lands the option on the accepted pre-tax price with a discount line of its own (2026-11-04)", () => {
    const { q, id } = withWork();
    const r = setAcceptedPrice(q, id, 900);
    expect(r.discountRate).toBe(0);
    expect(r.options[0].lines.find((l) => l.description === ACCEPTED_LINE)).toMatchObject({ section: "Discounts", qty: 1, uom: "flat", unitPrice: -100, include: true });
    expect(optionTotals(r.options[0].lines, r.discountRate, r.showHst).subtotal).toBe(900);
    const again = setAcceptedPrice(r, id, 875);
    expect(again.options[0].lines.filter((l) => l.description === ACCEPTED_LINE).map((l) => l.unitPrice)).toEqual([-125]);
  });

  it("moves only the option it is typed on, and reset clears only that one (2026-11-04)", () => {
    const { q, id } = withWork();
    const two = addOption(q);
    const id2 = two.options[1].id;
    const both = addLine(two, id2, { ...manualLine("Install", "Other work"), qty: 100, unitPrice: 20 });
    const sub = (x: typeof both, i: number) => optionTotals(x.options[i].lines, x.discountRate, x.showHst).subtotal;
    const r = setAcceptedPrice(both, id, 900);
    expect([sub(r, 0), sub(r, 1)]).toEqual([900, 2000]);
    const r2 = setAcceptedPrice(r, id2, 1800);
    expect([sub(r2, 0), sub(r2, 1)]).toEqual([900, 1800]);
    const back = resetAccepted(r2, id);
    expect([sub(back, 0), sub(back, 1)]).toEqual([1000, 1800]);
  });

  it("hands an old version-wide discount to each option the first time, so no other price moves", () => {
    const { q, id } = withWork();
    const two = addOption(setTerms(q, { discountRate: 0.1, discountReason: "Fall promotion" }));
    const id2 = two.options[1].id;
    const both = addLine(two, id2, { ...manualLine("Install", "Other work"), qty: 100, unitPrice: 20 });
    const sub = (x: typeof both, i: number) => optionTotals(x.options[i].lines, x.discountRate, x.showHst).subtotal;
    expect([sub(both, 0), sub(both, 1)]).toEqual([900, 1800]);
    const r = setAcceptedPrice(both, id, 950);
    expect([r.discountRate, r.discountReason]).toEqual([0, null]);
    expect([sub(r, 0), sub(r, 1)]).toEqual([950, 1800]);
    expect(acceptedReason(r.options[1])).toBe("Fall promotion");
    expect(acceptedReason(setAcceptedReason(r, id, "Senior").options[0])).toBe("Senior");
  });

  it("gives no discount at or above the list price, and changes nothing it cannot work from", () => {
    const { q, id } = withWork();
    expect(setAcceptedPrice(q, id, 1000).discountRate).toBe(0);
    expect(setAcceptedPrice(q, id, 1200)).toBe(q); // above the list: refused (2026-11-04)
    expect(setAcceptedPrice(q, id, null)).toBe(q);
    expect(setAcceptedPrice(q, id, -5)).toBe(q);
    expect(setAcceptedPrice(q, "recNoSuchOption0A", 500)).toBe(q);
    const empty = addOption(blankQuote());
    expect(setAcceptedPrice(empty, empty.options[0].id, 500)).toBe(empty);
  });
});

describe("accepted price above the list price is refused, and a discount in dollars (2026-10-22, 2026-11-04)", () => {
  const withWork = () => {
    const q = addOption(blankQuote());
    const id = q.options[0].id;
    return { id, q: addLine(q, id, { ...manualLine("Install", "Work"), qty: 100, unitPrice: 10 }) };
  };
  const adjustment = (q: ReturnType<typeof blankQuote>) => q.options[0].lines.find((l) => l.description === PRICE_ADJUSTMENT);

  it("changes nothing above the list price: an increase is a Private line or a rate (Albert, 2026-11-04)", () => {
    const { q, id } = withWork();
    const discounted = setTerms(q, { discountRate: 0.1 });
    expect(setAcceptedPrice(discounted, id, 1250)).toBe(discounted);
    expect(setAcceptedPrice(discounted, id, 1000.01)).toBe(discounted);
    expect(setAcceptedPrice(discounted, id, 1000).discountRate).toBe(0);
  });

  it("takes an older quote's above-list adjustment line off when a price is typed now", () => {
    const { q, id } = withWork();
    const old = addLine(q, id, { ...manualLine("Private", PRICE_ADJUSTMENT), uom: "flat", qty: 1, unitPrice: 250 });
    const down = setAcceptedPrice(old, id, 900);
    expect(adjustment(down)).toBeUndefined();
    expect(down.discountRate).toBe(0);
    expect(optionTotals(down.options[0].lines, down.discountRate, down.showHst).subtotal).toBe(900);
  });

  it("takes a discount in dollars as the list price less that amount", () => {
    const { q, id } = withWork();
    const off = (x: typeof q) => 0 - (x.options[0].lines.find((l) => l.description === ACCEPTED_LINE)?.unitPrice ?? 0);
    expect(off(setDiscountAmount(q, id, 100))).toBe(100);
    expect(off(setDiscountAmount(q, id, 0))).toBe(0);
    expect(off(setDiscountAmount(q, id, 2000))).toBe(1000);
    expect(setDiscountAmount(q, id, -5)).toBe(q);
    expect(setDiscountAmount(q, id, null)).toBe(q);
  });
});

describe("HST per option (Albert, 2026-11-04)", () => {
  it("switches one option only; the others keep theirs, and a saved option says Charged or Off", () => {
    const q = cleanEditorQuote({ showHst: true, options: [{ id: "a", name: "A", lines: [] }, { id: "b", name: "B", lines: [] }] });
    const next = setOptionHst(q, "b", false);
    expect(next.options.map((o) => optionHst(next, o))).toEqual([true, false]);
    expect(next.showHst).toBe(true);
    expect(optionFields(next.options[1], 2)[OPTION.chargeHst]).toBe("Off");
    expect(optionFields(setOptionHst(next, "b", true).options[1], 2)[OPTION.chargeHst]).toBe("Charged");
    // Never set: blank, so it follows the version as every option did before.
    expect(optionFields(next.options[0], 1)[OPTION.chargeHst]).toBeNull();
    expect(cleanEditorQuote(next).options[1].showHst).toBe(false);
  });

  it("sets every option at once, and the version follows so a new option starts the same way", () => {
    const q = setOptionHst(cleanEditorQuote({ showHst: true, options: [{ id: "a", name: "A", lines: [] }, { id: "b", name: "B", lines: [] }] }), "b", false);
    const off = setAllHst(q, false);
    expect(off.options.map((o) => optionHst(off, o))).toEqual([false, false]);
    expect(off.showHst).toBe(false);
    const on = setAllHst(off, true);
    expect(on.options.map((o) => optionFields(o, 1)[OPTION.chargeHst])).toEqual(["Charged", "Charged"]);
    expect(on.showHst).toBe(true);
  });
});

describe("unsaved changes on this device hold sending (Albert, 2026-11-05)", () => {
  it("reads when a kept draft was saved", () => {
    expect(unsavedDraftAt(JSON.stringify({ savedAt: "2026-11-05T15:42:00.000Z", quote: { options: [] }, base: "x" }))).toBe("2026-11-05T15:42:00.000Z");
  });
  it("still counts a draft with no time", () => {
    expect(unsavedDraftAt(JSON.stringify({ quote: { options: [] } }))).toBe("unknown");
  });
  it("is no draft when nothing is kept or the editor could not read it", () => {
    expect(unsavedDraftAt(null)).toBeNull();
    expect(unsavedDraftAt("")).toBeNull();
    expect(unsavedDraftAt("{not json")).toBeNull();
    expect(unsavedDraftAt("null")).toBeNull();
    expect(unsavedDraftAt(JSON.stringify({ savedAt: "2026-11-05T15:42:00.000Z" }))).toBeNull();
  });
});

describe("autosave keeps the editor's ids on screen (2026-11-05)", () => {
  const q = () => {
    const base = blankQuote();
    return addLine(base, base.options[0].id, manualLine("Install", "Install plank"));
  };

  it("renames options and lines through the map, and back", () => {
    const start = q();
    const opt = start.options[0].id;
    const line = start.options[0].lines[0].id;
    const ids = { [opt]: "recOpt0000000000A", [line]: "recLine000000000A" };
    const saved = renameIds(start, ids);
    expect(saved.options[0].id).toBe("recOpt0000000000A");
    expect(saved.options[0].lines[0].id).toBe("recLine000000000A");
    expect(renameIds(saved, invertIds(ids))).toEqual(start);
    expect(renameIds(start, {})).toBe(start);
  });

  it("gives a second use of an id its own, and leaves a quote with none alone", () => {
    const start = q();
    expect(distinctIds(start)).toBe(start);
    const line = start.options[0].lines[0];
    const twice = { ...start, options: [{ ...start.options[0], lines: [line, { ...line }] }] };
    const fixed = distinctIds(twice);
    expect(fixed.options[0].lines[0].id).toBe(line.id);
    expect(fixed.options[0].lines[1].id).not.toBe(line.id);
    expect(new Set(fixed.options[0].lines.map((l) => l.id)).size).toBe(2);
  });
});


describe("Moulding is its own section (Albert, 2026-11-06)", () => {
  const rows: RateRow[] = [
    R({ id: "recRateBase000001", spec: "BASEBOARD - 4-5in (Labor Only)", uom: "linear ft" }),
    R({ id: "recRateShoe000001", spec: "SHOEMOLD - (Labor Only)", uom: "linear ft" }),
    R({ id: "recRateTm00000001", spec: "TM and Reducers", uom: "each" }),
    R({ id: "recRatePaint00001", labourType: "Paint", spec: "PAINT: Baseboards", uom: "linear ft" }),
    R({ id: "recRateTG00000001", spec: "SOLID HARDWOOD - T&G" }),
    R({ id: "recRateNose000001", spec: "NOSINGS", uom: "each" }),
  ];
  const c2 = buildCatalogue(rows, []);
  const specs = (section: string) => searchCatalogue(c2, "", section, 50).map((e) => (e.kind === "rate" ? e.spec : ""));
  it("offers mouldings and their paint under Moulding, and no longer under Install", () => {
    expect(specs("Moulding").sort()).toEqual(["BASEBOARD - 4-5in (Labor Only)", "PAINT: Baseboards", "SHOEMOLD - (Labor Only)", "TM and Reducers"]);
    expect(specs("Install").sort()).toEqual(["NOSINGS", "SOLID HARDWOOD - T&G"]);
  });
  it("offers the Rate Card's own Moulding rows under Moulding, nosings included, and never under Install (2026-11-07)", () => {
    const c3 = buildCatalogue([R({ id: "recRateCase000001", labourType: "Moulding", spec: "Casing (Material + Labor) - All Types", uom: "linear ft" }), R({ id: "recRateNoseM00001", labourType: "Moulding", spec: "NOSINGS", uom: "each" }), R({ id: "recRateTG00000002", spec: "SOLID HARDWOOD - T&G" })], []);
    const in3 = (section: string) => searchCatalogue(c3, "", section, 50).map((e) => (e.kind === "rate" ? e.spec : "")).sort();
    expect(in3("Moulding")).toEqual(["Casing (Material + Labor) - All Types", "NOSINGS"]);
    expect(in3("Install")).toEqual(["SOLID HARDWOOD - T&G"]);
    expect(searchCatalogue(c3, "casing", "Moulding", 50)).toHaveLength(1);
  });
  it("puts a moulding line in Moulding as Install work", () => {
    const l = lineFromEntry(c2.find((e) => e.kind === "rate" && e.spec.startsWith("BASEBOARD"))!, "Moulding");
    expect([l.section, l.lineType]).toEqual(["Moulding", "Install"]);
  });
});

describe("catalogue products in the Materials picker (2026-11-17)", () => {
  const p = { recordId: "recTEST000000001", sku: "TST-OAK-01", name: "Test Oak Plank", rate: 5.5, cost: 3.25 };
  it("makes a product line priced from the catalogue, per sqft, from 1 with waste", () => {
    const l = productLine(p);
    expect([l.sourceKind, l.sourceId, l.section, l.lineType, l.uom, l.qty, l.waste]).toEqual(["product", "recTEST000000001", "Materials", "Material", "sqft", 1, 0.1]);
    expect([l.unitPriceSnap, l.unitCostSnap, l.unitPrice, l.hasSource]).toEqual([5.5, 3.25, null, true]);
    expect(l.description).toBe("Test Oak Plank (TST-OAK-01)");
    expect(lineTotal(l)).toBeCloseTo(6.05);
  });
  it("takes 15% waste for herringbone or tile", () => {
    expect(productLine({ ...p, name: "Test Herringbone Oak" }).waste).toBe(0.15);
    expect(productLine({ ...p, name: "Test Porcelain Tile" }).waste).toBe(0.15);
  });
  it("puts an exact SKU first, then a SKU that starts with the query", () => {
    const list = [
      { sku: "B-100", name: "Alpha" },
      { sku: "A-100X", name: "Beta" },
      { sku: "a-100", name: "Gamma" },
    ];
    expect(rankProducts(list, "A-100").map((x) => x.name)).toEqual(["Gamma", "Beta", "Alpha"]);
  });
});

describe("box size beside a catalogue product (2026-11-17)", () => {
  it("reads as sf/box, and as nothing when the catalogue has none", () => {
    expect(boxText(22.456)).toBe("22.46 sf/box");
    expect(boxText(20)).toBe("20 sf/box");
    expect([boxText(null), boxText(undefined), boxText(0)]).toEqual(["", "", ""]);
  });
});

describe("one box more or less (2026-12-11)", () => {
  it("steps a whole count by one box, waste kept, and lands on whole boxes", () => {
    // 100 sf + 20% = 120 sf = 6 boxes of 20.
    const more = stepBoxes({ qty: 100, waste: 0.2 }, 20, 1)!;
    const less = stepBoxes({ qty: 100, waste: 0.2 }, 20, -1)!;
    expect(fullBoxes({ qty: more, waste: 0.2 }, 20)).toMatchObject({ boxes: 7, whole: true });
    expect(fullBoxes({ qty: less, waste: 0.2 }, 20)).toMatchObject({ boxes: 5, whole: true });
  });
  it("from part of a box goes to the next whole box either way", () => {
    // 100 sf + 10% = 110 sf = 5.5 boxes: + gives 6, - gives 5.
    expect(fullBoxes({ qty: stepBoxes({ qty: 100, waste: 0.1 }, 20, 1)!, waste: 0.1 }, 20)).toMatchObject({ boxes: 6, whole: true });
    expect(fullBoxes({ qty: stepBoxes({ qty: 100, waste: 0.1 }, 20, -1)!, waste: 0.1 }, 20)).toMatchObject({ boxes: 5, whole: true });
  });
  it("never goes below one box, and nothing without a box size or quantity", () => {
    expect(stepBoxes({ qty: 20, waste: 0 }, 20, -1)).toBeNull();
    expect(stepBoxes({ qty: 100, waste: 0.1 }, null, 1)).toBeNull();
    expect(stepBoxes({ qty: null, waste: 0.1 }, 20, 1)).toBeNull();
  });
});

describe("whole boxes on a product line (2026-11-17)", () => {
  it("rounds the quantity up so qty x (1 + waste) orders the next whole box", () => {
    const fb = fullBoxes({ qty: 100, waste: 0.1 }, 20);
    expect(fb).toMatchObject({ boxes: 5.5, up: 6, whole: false });
    // 6 boxes x 20 sf = 120 sf ordered; 120 / 1.1 = 109.0909.. rounded up to the cent.
    expect(fb!.qty).toBe(109.1);
    expect(lineTotal({ ...productLine({ recordId: "recTEST000000001", sku: "T", name: "Test", rate: 1, cost: 1 }), qty: fb!.qty, waste: 0.1 })).toBeGreaterThanOrEqual(120);
  });
  it("says whole when it already is, and nothing without a box size or a quantity", () => {
    expect(fullBoxes({ qty: 100, waste: 0.2 }, 20)).toMatchObject({ boxes: 6, whole: true, qty: 100 });
    expect(fullBoxes({ qty: 100, waste: 0.1 }, null)).toBeNull();
    expect(fullBoxes({ qty: null, waste: 0.1 }, 20)).toBeNull();
  });
  it("never orders short after rounding", () => {
    for (const [qty, waste, box] of [[87.3, 0.1, 23.46], [412, 0.15, 19.92], [55.5, 0, 31.2], [1000, 0.1, 22.17]] as const) {
      const fb = fullBoxes({ qty, waste }, box)!;
      expect(Math.round(fb.qty * (1 + waste) * 100) / 100).toBeGreaterThanOrEqual(Math.round(fb.up * box * 100) / 100);
      expect(fullBoxes({ qty: fb.qty, waste }, box)!.up).toBe(fb.up);
    }
  });
});

describe("a new contractor from the quote (2026-11-28): the save copies the line's row for them", () => {
  const cc = buildCatalogue(
    [
      ...rates,
      R({ id: "recRateF000000001", labourType: "Remove", spec: "OLD CARPET", contractor: "Crew B", rate: 0.5, cost: 0.3 }),
    ],
    stairs,
  );
  const get = (key: string) => cc.find((e) => e.key === key)!;
  function job() {
    let q = blankQuote();
    const opt = q.options[0].id;
    q = addLine(q, opt, { ...lineFromEntry(get("Install|CLICK PLANK"), "Install"), qty: 100 });
    q = addLine(q, opt, { ...lineFromEntry(get("Remove|OLD CARPET"), "Removal"), qty: 100 });
    q = addLine(q, opt, { ...lineFromEntry(get("Disposal|SMALL BIN"), "Disposal"), qty: 1 });
    return { q, opt };
  }

  it("a line keeps its price, cost and row, and reads as the new person's until it saves", () => {
    const { q, opt } = job();
    const l0 = q.options[0].lines[0];
    const x = setNewContractor(q, opt, l0.id, "  New  Crew ", cc).options[0].lines[0];
    expect([x.contractor, x.newContractor, x.sourceId, x.unitPriceSnap, x.unitCostSnap]).toEqual(["New Crew", "New Crew", l0.sourceId, l0.unitPriceSnap, l0.unitCostSnap]);
    // Someone already on the card for this work is an ordinary pick.
    const known = setNewContractor(q, opt, l0.id, "crew a", cc).options[0].lines[0];
    expect([known.contractor, known.newContractor, known.sourceId]).toEqual(["Crew A", undefined, "recRateA000000001"]);
    // Picking a contractor from the card again drops the mark.
    const back = setContractor(setNewContractor(q, opt, l0.id, "New Crew", cc), opt, l0.id, "Crew B", cc).options[0].lines[0];
    expect([back.contractor, back.newContractor]).toEqual(["Crew B", undefined]);
  });

  it("a new crew takes every line there is a choice of; shared rows stay", () => {
    const { q, opt } = job();
    const r = setCrew(q, opt, "New Crew", cc, true);
    expect(r.quote.options[0].lines.map((l) => [l.contractor, l.newContractor ?? null])).toEqual([["New Crew", "New Crew"], ["New Crew", "New Crew"], ["Crew C", null]]);
    expect(r.cannot).toEqual([]);
    expect(crewState(r.quote.options[0].lines[0], "new crew", cc)).toBe("crew");
    // Without the copy, as before: lines with no row for them are left and listed.
    expect(setCrew(q, opt, "New Crew", cc).cannot.length).toBe(2);
  });

  it("crews match without case: an option saved as ROY keeps Roy's lines", () => {
    expect(sameCrew("ROY", " roy ")).toBe(true);
    expect(sameCrew("", "")).toBe(false);
    const { q, opt } = job();
    const a = setCrew(q, opt, "Crew A", cc).quote;
    expect(crewState(a.options[0].lines[0], "CREW A", cc)).toBe("crew");
  });

  it("the save needs one copy per row and person, then points the lines at them", () => {
    const { q, opt } = job();
    let x = setCrew(q, opt, "New Crew", cc, true).quote;
    x = addLine(x, opt, { ...lineFromEntry(get("Install|CLICK PLANK"), "Install"), qty: 5 });
    x = setNewContractor(x, opt, x.options[0].lines[3].id, "new crew", cc);
    const needs = copiesNeeded(x);
    // The second install line is on the same row as the first: one copy serves both.
    expect(x.options[0].lines[3].sourceId).toBe(x.options[0].lines[0].sourceId);
    expect(needs.map((n) => [n.sourceId, n.name])).toEqual([
      [x.options[0].lines[0].sourceId, "New Crew"],
      [x.options[0].lines[1].sourceId, "New Crew"],
    ]);
    expect(newNames(needs)).toEqual([{ name: "New Crew", roles: ["Subcontractor"] }]);
    const rows = new Map(needs.map((n, i) => [pairKey(n.sourceId, n.name), `recCopy00000000${i}0`.slice(0, 17)]));
    const done = applyCopies(x, rows);
    expect(done.options[0].lines.every((l) => !l.newContractor)).toBe(true);
    expect(done.options[0].lines.map((l) => l.sourceId?.startsWith("recCopy") ?? false)).toEqual([true, true, false, true]);
    expect(copiesNeeded(done)).toEqual([]);
  });

  it("offers only active people whose role fits the work, and gives a new person the role of their lines", () => {
    expect([rolesForWork("Disposal"), rolesForWork("delivery"), rolesForWork("Install"), rolesForWork(null)]).toEqual([["Bin Disposal"], ["Delivery"], ["Subcontractor", "GC"], ["Subcontractor", "GC"]]);
    const bins = { active: true, roles: ["Bin Disposal"] };
    expect([fitsWork(bins, "Disposal"), fitsWork(bins, "Install"), fitsWork({ ...bins, active: false }, "Disposal"), fitsWork({ active: true, roles: ["GC"] }, "Remove")]).toEqual([true, false, false, true]);
    expect(newNames([
      { sourceId: "recRateD000000001", name: "Bin Co", labourType: "Disposal" },
      { sourceId: "recRateA000000001", name: "bin co", labourType: "Install" },
    ])).toEqual([{ name: "Bin Co", roles: ["Bin Disposal", "Subcontractor"] }]);
  });

  it("a crew never takes disposal or delivery, even with a bin company per row", () => {
    const bins = buildCatalogue(
      [...rates, R({ id: "recRateF000000001", labourType: "Remove", spec: "OLD CARPET", contractor: "Crew B", rate: 0.5, cost: 0.3 }), R({ id: "recRateK000000001", labourType: "Disposal", spec: "SMALL BIN", contractor: "Bin Co", uom: "flat", rate: 300, cost: 240 })],
      stairs,
    );
    expect(crewsOf(bins).map((c) => c.name)).not.toContain("Bin Co");
    let q = blankQuote();
    const opt = q.options[0].id;
    q = addLine(q, opt, { ...lineFromEntry(bins.find((e) => e.key === "Disposal|SMALL BIN")!, "Disposal"), qty: 1 });
    const before = q.options[0].lines[0].contractor;
    const r = setCrew(q, opt, "New Crew", bins, true);
    expect([r.quote.options[0].lines[0].contractor, r.quote.options[0].lines[0].newContractor, r.cannot.length]).toEqual([before, undefined, 0]);
    expect(crewState(r.quote.options[0].lines[0], "New Crew", bins)).toBeNull();
  });

  it("keeps the mark through a save's cleaning, on Rate Card lines only", () => {
    const clean = cleanEditorQuote({ options: [{ name: "A", lines: [
      { sourceKind: "rate", sourceId: "recRateA000000001", newContractor: "  New   Crew " },
      { sourceKind: "manual", sourceId: null, newContractor: "Nobody" },
    ] }] });
    expect(clean.options[0].lines.map((l) => l.newContractor)).toEqual(["New Crew", undefined]);
  });

  it("copies the source row's work, unit, rates and material for the person: on, Needs Review, Copied From", () => {
    const source = { id: "recRateA000000001", fields: {
      [RATE.laborType]: { id: "sel1", name: "Install" }, [RATE.spec]: "CLICK PLANK", [RATE.uom]: { id: "sel2", name: "sqft" },
      [RATE.rate]: 2, [RATE.laborCost]: 1.2, [RATE.materialCost]: 0, [RATE.defaultMaterial]: [{ id: "recMat0000000001x", name: "Glue" }],
      [RATE.contractor]: { id: "sel3", name: "Crew A" }, [RATE.productNote]: "the source's own note", flde5UAa4ijJFGbAM: [{ id: "recLine000000001x" }],
    } };
    const f = copyFields(source, "New Crew", "note");
    expect(f).toEqual({
      [RATE.laborType]: "Install", [RATE.spec]: "CLICK PLANK", [RATE.uom]: "sqft", [RATE.rate]: 2, [RATE.laborCost]: 1.2, [RATE.materialCost]: 0,
      [RATE.defaultMaterial]: ["recMat0000000001x"], [RATE.rateKey]: "Install | CLICK PLANK | New Crew", [RATE.contractor]: "New Crew",
      [RATE.active]: true, [RATE.importStatus]: "Needs Review", [RATE.copiedFrom]: ["recRateA000000001"], [RATE.productNote]: "note",
    });
    const card = [{ id: "recHas0000000001x", fields: { [RATE.laborType]: { name: "Install" }, [RATE.spec]: "click plank", [RATE.contractor]: { name: "new crew" } } }];
    expect(existingCopy(card, source, "New Crew")).toBe("recHas0000000001x");
    expect(existingCopy(card, source, "Other Crew")).toBeNull();
  });
});
