import { describe, expect, it } from "vitest";
import { addDiscount, addLine, blankQuote, boxOf, buildCatalogue, roundToBoxes, lineFromEntry, manualLine, productLine, removeDiscount, updateLine, type CardEntry, type EditorQuote } from "../src/lib/editor/model";
import { addChoice, addProblem, choicesOf, choiceLabel, inSlot, orderAlternatives, orderOptions, removeAlternative, slotsOf, startChoices, startProblem, syncChoices, MAX_COMBOS } from "../src/lib/editor/choices";
import { autoLink, fits, floorType, followInstall, glueChip, glueForWidth, installKind, isLinkableInstall, linkMaterial, linkProblems, needsGlue, plankWidth, resetMethod, type FactsMap } from "../src/lib/editor/links";
import type { MaterialRow, RateRow } from "../src/lib/quotes/types";

/*
 * Invented products, rates and contractors only (quote/CLAUDE.md rule 4). Vault
 * 05_decisions/2026-11-30-quote-wide-plank-glue-and-linked-materials.
 */

const R = (o: Partial<RateRow>): RateRow => ({ id: "recRate0000000000", labourType: "Install", spec: "X", contractor: "Crew A", uom: "sqft", rate: 2, cost: 1, minCharge: null, defaultWaste: null, ...o });
const mats: MaterialRow[] = [
  { id: "recGlueAssist0001", name: "Assist glue one", group: "Assist", cost: 0.2, price: 0.3 },
  { id: "recGlueAssist0002", name: "Assist glue two", group: "Assist", cost: 0.3, price: 0.45 },
  { id: "recGlueAssistBona", name: "Silane Based: Sausage-Bona R850T (or Equivalent)", group: "Assist", cost: 0.35, price: 0.55 },
];
const rates: RateRow[] = [
  R({ id: "recRateEngNail001", spec: "ENGINEERED HARDWOOD - T&G", rate: 1.5, cost: 1 }),
  R({ id: "recRateEngAsst001", spec: "ENGINEERED HARDWOOD - T&G (Nail + Glue Assist)", rate: 1.8, cost: 1.2, materialGroup: "Assist", defaultMaterialId: "recGlueAssist0001" }),
  R({ id: "recRateEngFull001", spec: "ENGINEERED HARDWOOD - T&G (Full Gluedown)", rate: 2.2, cost: 1.5 }),
  R({ id: "recRateClick00001", spec: "VINYL / LAMINATE - Click", rate: 1.2, cost: 0.8 }),
  R({ id: "recRateSubfl00001", spec: "SUBFLOOR - NEW (3/4\" Plywood)", rate: 3, cost: 2 }),
];
const cat: CardEntry[] = buildCatalogue(rates, [], mats);
const entry = (spec: string) => cat.find((e) => e.kind === "rate" && e.spec === spec)!;

const prod = (sku: string, name: string, rate: number) => productLine({ recordId: `rec${sku.padEnd(14, "0")}`, sku, name, rate, cost: rate / 2 });
const facts: FactsMap = {
  [`rec${"ENG5".padEnd(14, "0")}`]: { boxSf: 20, category: "Engineered hardwood", widthIn: 5, profile: "T&G (tongue & groove)" },
  [`rec${"ENG75".padEnd(14, "0")}`]: { boxSf: 25, category: "Engineered hardwood", widthIn: 7.5, profile: "T&G (tongue & groove)" },
  [`rec${"SPC".padEnd(14, "0")}`]: { boxSf: 22, category: "LVP", widthIn: 7, profile: "Click" },
  [`rec${"LAM".padEnd(14, "0")}`]: { boxSf: 22, category: "Laminate", widthIn: 8, profile: "Click" },
};

function hardwoodQuote(): { q: EditorQuote; opt: string; install: string; floor: string } {
  let q = blankQuote();
  const opt = q.options[0].id;
  q = addLine(q, opt, { ...lineFromEntry(entry("ENGINEERED HARDWOOD - T&G"), "Install", "Crew A"), qty: 800 });
  q = addLine(q, opt, prod("ENG5", "Oak 5in", 6));
  const [install, floor] = q.options[0].lines.map((l) => l.id);
  return { q, opt, install, floor };
}

describe("what an install lays, and what fits it (2026-11-30)", () => {
  it("reads the Rate Card's install rows", () => {
    expect(installKind({ spec: "SOLID HARDWOOD - T&G (Nail + Full Gluedown)", description: "" })).toBe("hardwood-tg");
    // One click install for vinyl, laminate and engineered (2026-12-01).
    expect(installKind({ spec: "ENGINEERED - Click", description: "" })).toBe("click-any");
    expect(installKind({ spec: "VINYL / LAMINATE / ENGINEERED - Click", description: "" })).toBe("click-any");
    expect(installKind({ spec: "VINYL / LAMINATE - Click", description: "" })).toBe("click-any");
    expect(installKind({ spec: "VINYL | LAMINATE | ENG - Click", description: "" })).toBe("click-any");
    expect(installKind({ spec: "Herringbone. - 3/4\" (Staple + Glue Assist)", description: "" })).toBe("herringbone-wood");
    expect(installKind({ spec: "GLUE - Vinyl Full Gluedown", description: "" })).toBe("vinyl-glue");
    expect(installKind({ spec: "TILES - 1224/2424", description: "" })).toBe("tile");
  });

  it("links only to floors being laid, never subfloor, a glue add-on or refinishing", () => {
    const base = { section: "Install", lineType: "Install", uom: "sqft", labourType: "Install", description: "" };
    expect(isLinkableInstall({ ...base, spec: "ENGINEERED HARDWOOD - T&G" })).toBe(true);
    expect(isLinkableInstall({ ...base, spec: "Herringbone. - 3/4\" (Staple + Glue Assist)" })).toBe(true);
    expect(isLinkableInstall({ ...base, spec: "SUBFLOOR - NEW (3/4\" Plywood)" })).toBe(false);
    expect(isLinkableInstall({ ...base, spec: "GLUE ASSIST - Hardwood" })).toBe(false);
    expect(isLinkableInstall({ ...base, spec: "GLUE - Hardwood Full Gluedown (WITH Nail)" })).toBe(false);
    expect(isLinkableInstall({ ...base, labourType: "Refinish", spec: "SAND AND COAT" })).toBe(false);
  });

  it("blocks vinyl on an engineered T&G install, and lets solid and engineered share hardwood T&G", () => {
    const tg = { spec: "ENGINEERED HARDWOOD - T&G", description: "Engineered hardwood install" };
    const vinyl = prod("SPC", "Vinyl plank", 4);
    expect(fits(tg, vinyl, facts)).toEqual({ ok: false, why: expect.stringMatching(/^Vinyl doesn't go on/) });
    expect(fits(tg, prod("ENG5", "Oak 5in", 6), facts).ok).toBe(true);
    expect(fits({ spec: "SOLID HARDWOOD - T&G", description: "" }, prod("ENG5", "Oak 5in", 6), facts).ok).toBe(true);
    // A click engineered plank never goes on a T&G install.
    expect(fits(tg, { sourceKind: "rate", sourceId: "recRateMat0000001", spec: "Engineered (Click)", description: "Engineered (Click)" }, facts).ok).toBe(false);
    // A click install takes an engineered click plank as well as vinyl (2026-12-01).
    const click = { spec: "VINYL / LAMINATE / ENGINEERED - Click", description: "" };
    expect(fits(click, { sourceKind: "rate", sourceId: "recRateMat0000001", spec: "Engineered (Click)", description: "Engineered (Click)" }, facts).ok).toBe(true);
    expect(fits(click, vinyl, facts).ok).toBe(true);
        // Not knowing what either is never blocks.
    expect(fits({ spec: null, description: "Special install" }, vinyl, facts).ok).toBe(true);
  });

  it("reads a Rate Card material's type from its words", () => {
    const m = (spec: string) => ({ sourceKind: "rate" as const, sourceId: "recRateMat0000001", spec, description: spec });
    expect(floorType(m("9mm - Standard Vinyl Plank"), {})).toBe("lvp");
    expect(floorType(m("Herringbone (7mm Vinyl)"), {})).toBe("lvp");
    expect(floorType(m("Solid Hardwood (3/4\")"), {})).toBe("solid");
    expect(floorType(m("Porcelain Tiles"), {})).toBe("tile");
  });
});

describe("linking a material to its install (2026-11-30)", () => {
  it("links, takes the install's square feet, and follows every change to them", () => {
    const { q, opt, install, floor } = hardwoodQuote();
    const r = linkMaterial(q, opt, floor, install, facts);
    expect(r.refused).toBeNull();
    const o = r.quote.options[0];
    expect(o.lines[0].link).toBeTruthy();
    expect(o.lines[1].link).toBe(o.lines[0].link);
    expect(o.lines[1].qty).toBe(800);
    const next = followInstall(r.quote, updateLine(r.quote, opt, install, { qty: 950 }));
    expect(next.options[0].lines[1].qty).toBe(950);
    // Waste stays the material's own.
    expect(next.options[0].lines[1].waste).toBe(0.1);
  });

  it("refuses a material that doesn't fit, and flags one that slipped through", () => {
    let { q } = hardwoodQuote();
    const opt = q.options[0].id;
    q = addLine(q, opt, prod("SPC", "Vinyl plank", 4));
    const vinyl = q.options[0].lines[2].id;
    const r = linkMaterial(q, opt, vinyl, q.options[0].lines[0].id, facts);
    expect(r.refused).toMatch(/Vinyl doesn't go on/);
    expect(r.quote).toBe(q);
    // Typed in by hand with the link already on it (an older line, a copy): flagged.
    const slipped = updateLine(q, opt, vinyl, { link: "abc123" });
    const withKey = updateLine(slipped, opt, q.options[0].lines[0].id, { link: "abc123" });
    expect(linkProblems(withKey.options[0], facts).map((p) => p.lineId)).toEqual([vinyl]);
  });

  it("links a new material to the option's only install when it fits", () => {
    const { q } = hardwoodQuote();
    const o = q.options[0];
    expect(autoLink(o, prod("ENG75", "Oak 7.5in", 8), facts).install?.id).toBe(o.lines[0].id);
    expect(autoLink(o, prod("SPC", "Vinyl", 4), facts)).toEqual({ install: null, refused: expect.stringMatching(/Vinyl/) });
  });
});

describe("wide planks get glue (2026-11-30)", () => {
  it("reads a width from the catalogue, else the words, never a thickness", () => {
    expect(plankWidth(prod("ENG75", "x", 1), facts)).toBe(7.5);
    expect(plankWidth({ sourceKind: "manual", sourceId: null, spec: null, description: "White oak 7-1/2\" wide" }, {})).toBe(7.5);
    expect(plankWidth({ sourceKind: "manual", sourceId: null, spec: null, description: "Oak 3/4\" solid" }, {})).toBeNull();
    expect(needsGlue(prod("ENG75", "x", 1), facts)).toBe(true);
    expect(needsGlue(prod("ENG5", "x", 1), facts)).toBe(false);
    // Only hardwood: an 8in laminate needs no glue.
    expect(needsGlue(prod("LAM", "x", 1), facts)).toBe(false);
  });

  it("moves Nail down to Nail + Glue Assist for a 7in+ flooring, and back for a narrower one", () => {
    const { q: q0, opt, install, floor } = hardwoodQuote();
    const q1 = linkMaterial(q0, opt, floor, install, facts).quote;
    const wide = updateLine(q1, opt, floor, { sourceId: `rec${"ENG75".padEnd(14, "0")}`, description: "Oak 7.5in (ENG75)" });
    const g = glueForWidth(q1, wide, cat, facts);
    const l = g.quote.options[0].lines[0];
    expect(l.spec).toBe("ENGINEERED HARDWOOD - T&G (Nail + Glue Assist)");
    expect(l.glueByWidth).toBe(true);
    // The Bona sausage (Albert: "standard is the bona sausage"), not the row's Default Material; the quantity kept.
    expect(l.materialId).toBe("recGlueAssistBona");
    expect(l.description).toMatch(/R850T/);
    expect(l.qty).toBe(800);
    expect(g.notices).toEqual([expect.objectContaining({ optionId: opt, added: true })]);
    expect(glueChip(g.quote.options[0], l, facts)?.tone).toBe("auto");

    const narrow = updateLine(g.quote, opt, floor, { sourceId: `rec${"ENG5".padEnd(14, "0")}`, description: "Oak 5in (ENG5)" });
    const back = glueForWidth(g.quote, narrow, cat, facts);
    const b = back.quote.options[0].lines[0];
    expect(b.spec).toBe("ENGINEERED HARDWOOD - T&G");
    expect(b.glueByWidth).toBeUndefined();
    expect(b.materialId ?? null).toBeNull();
    expect(back.notices).toEqual([expect.objectContaining({ added: false })]);
  });

  it("a method picked by hand loses the plank-width mark, even one saved with it (2026-12-01)", () => {
    const { q: q0, opt, install, floor } = hardwoodQuote();
    let q = linkMaterial(q0, opt, floor, install, facts).quote;
    q = glueForWidth(q, updateLine(q, opt, floor, { sourceId: `rec${"ENG75".padEnd(14, "0")}` }), cat, facts).quote;
    expect(q.options[0].lines[0].glueByWidth).toBe(true);
    // As saved before the fix: Full gluedown picked by hand, the mark still on it.
    const full = updateLine(q, opt, install, { ...lineFromEntry(entry("ENGINEERED HARDWOOD - T&G (Full Gluedown)"), "Install", "Crew A"), id: install, qty: 1370, link: q.options[0].lines[0].link, glueByWidth: true });
    const healed = glueForWidth(q, full, cat, facts).quote.options[0].lines[0];
    expect(healed.spec).toMatch(/Full Gluedown/);
    expect(healed.glueByWidth).toBeUndefined();
    expect(glueChip(glueForWidth(q, full, cat, facts).quote.options[0], healed, facts)?.tone).toBe("hand");
  });

  it("never touches a method picked by hand (the lock)", () => {
    const { q: q0, opt, install, floor } = hardwoodQuote();
    let q = linkMaterial(q0, opt, floor, install, facts).quote;
    // Staff pick glue assist for a 5in plank: it stays, and stays when the flooring narrows or widens.
    q = updateLine(q, opt, install, { ...lineFromEntry(entry("ENGINEERED HARDWOOD - T&G (Nail + Glue Assist)"), "Install", "Crew A", "Standard", "recGlueAssist0002"), id: install, qty: 800, link: q.options[0].lines[0].link });
    const g = glueForWidth(q, q, cat, facts);
    expect(g.quote.options[0].lines[0].spec).toMatch(/Glue Assist/);
    expect(g.quote.options[0].lines[0].glueByWidth).toBeUndefined();
    expect(glueChip(g.quote.options[0], g.quote.options[0].lines[0], facts)?.tone).toBe("hand");
    const wide = updateLine(g.quote, opt, floor, { sourceId: `rec${"ENG75".padEnd(14, "0")}` });
    const kept = glueForWidth(g.quote, wide, cat, facts).quote;
    expect(kept.options[0].lines[0].materialId).toBe("recGlueAssist0002");

    // Reset ("What about 'reseting it'"): back to Nail down, and the width rule decides again.
    const reset = resetMethod(kept, opt, install, cat);
    expect(reset.options[0].lines[0].spec).toBe("ENGINEERED HARDWOOD - T&G");
    const ruled = glueForWidth(kept, reset, cat, facts).quote.options[0].lines[0];
    expect([ruled.spec, ruled.glueByWidth]).toEqual(["ENGINEERED HARDWOOD - T&G (Nail + Glue Assist)", true]);
    // A narrow plank after a reset stays on Nail down.
    const narrowReset = resetMethod(g.quote, opt, install, cat);
    expect(glueForWidth(g.quote, narrowReset, cat, facts).quote.options[0].lines[0].spec).toBe("ENGINEERED HARDWOOD - T&G");
  });
});

describe("choices on several installs (2026-11-30)", () => {
  function twoAreas() {
    let q = blankQuote();
    const opt = q.options[0].id;
    q = addLine(q, opt, { ...lineFromEntry(entry("ENGINEERED HARDWOOD - T&G"), "Install", "Crew A"), qty: 800, area: "Main floor" });
    q = addLine(q, opt, { ...lineFromEntry(entry("VINYL / LAMINATE - Click"), "Install", "Crew A"), qty: 500, area: "Basement" });
    q = addLine(q, opt, prod("ENG5", "Oak 5in", 6));
    q = addLine(q, opt, prod("SPC", "Vinyl plank", 4));
    q = addLine(q, opt, { ...manualLine("Delivery", "Delivery"), qty: 1, unitPrice: 150 });
    const [main, base, oak, vinyl] = q.options[0].lines.map((l) => l.id);
    q = linkMaterial(q, opt, oak, main, facts).quote;
    q = linkMaterial(q, opt, vinyl, base, facts).quote;
    return { q, opt, main, base, oak, vinyl };
  }

  it("makes every combination, one flooring picked per install", () => {
    const { q: q0, opt, oak, vinyl } = twoAreas();
    let q = startChoices(q0, opt, oak);
    q = addChoice(q, opt, prod("ENG75", "Oak 7.5in", 8), q.options[0].lines.find((l) => l.id === oak)!.link);
    expect(q.options).toHaveLength(2);
    // A second set needs its own install: the vinyl is linked to the basement, so it can start one.
    expect(startProblem(q, opt, vinyl)).toBeNull();
    q = startChoices(q, opt, vinyl);
    const vSlot = q.options[0].lines.find((l) => l.id === vinyl)!.link!;
    q = addChoice(q, opt, prod("LAM", "Laminate", 3), vSlot);
    const group = choicesOf(q, q.options[0]);
    expect(group).toHaveLength(4);
    const slots = slotsOf(group);
    expect(slots.map((s) => s.alts.length)).toEqual([2, 2]);
    // Every pairing exists once.
    const pairs = group.map((o) => choiceLabel(o)).sort();
    expect(new Set(pairs).size).toBe(4);
    expect(pairs.some((p) => /Oak 7\.5in.*\+.*Laminate/.test(p))).toBe(true);
  });

  it("shares square feet within an install's set and keeps the shared lines in step", () => {
    const { q: q0, opt, oak, vinyl } = twoAreas();
    let q = startChoices(q0, opt, oak);
    q = addChoice(q, opt, prod("ENG75", "Oak 7.5in", 8), q.options[0].lines.find((l) => l.id === oak)!.link);
    q = startChoices(q, opt, vinyl);
    q = addChoice(q, opt, prod("LAM", "Laminate", 3), q.options[0].lines.find((l) => l.id === vinyl)!.link);
    const other = q.options[3];
    const vLine = inSlot(other, q.options[0].lines.find((l) => l.id === vinyl)!.link!)!;
    const q2 = syncChoices(q, updateLine(q, other.id, vLine.id, { qty: 520 }));
    const vKey = vLine.link!;
    for (const o of choicesOf(q2, q2.options[0])) expect(inSlot(o, vKey)!.qty).toBe(520);
    // The oak set's square feet are untouched.
    const oKey = q.options[0].lines.find((l) => l.id === oak)!.link!;
    for (const o of choicesOf(q2, q2.options[0])) expect(inSlot(o, oKey)!.qty).toBe(800);
  });

  it("never offers the same catalogue product twice for one install", () => {
    const { q: q0, opt, oak } = twoAreas();
    const q = startChoices(q0, opt, oak);
    const key = q.options[0].lines.find((l) => l.id === oak)!.link;
    expect(addProblem(q, opt, key, prod("ENG5", "Oak 5in", 6))).toMatch(/already offered/);
    expect(addChoice(q, opt, prod("ENG5", "Oak 5in", 6), key)).toBe(q);
    expect(addProblem(q, opt, key, prod("ENG75", "Oak 7.5in", 8))).toBeNull();
  });

  it("keeps one standard material at two prices as two floorings, in every combination", () => {
    // Albert: the standard material "can be in different lines with different prices as they represent different skus".
    const { q: q0, opt, oak, vinyl } = twoAreas();
    const std = (price: number) => ({ ...lineFromEntry(entry("ENGINEERED HARDWOOD - T&G"), "Materials", "Crew A"), sourceKind: "rate" as const, labourType: "Material", spec: "Engineered (3/4\")", description: "Material | Engineered (3/4\")", uom: "sqft", unitPrice: price });
    let q = startChoices(q0, opt, oak);
    const oKey = q.options[0].lines.find((l) => l.id === oak)!.link!;
    expect(addProblem(q, opt, oKey, std(4.2))).toBeNull();
    q = addChoice(q, opt, std(4.2), oKey);
    q = addChoice(q, opt, std(5.1), oKey);
    expect(choicesOf(q, q.options[0])).toHaveLength(3);
    q = startChoices(q, opt, vinyl);
    const vKey = q.options[0].lines.find((l) => l.id === vinyl)!.link!;
    q = addChoice(q, opt, prod("LAM", "Laminate", 3), vKey);
    const group = choicesOf(q, q.options[0]);
    // 3 floorings on the main floor (two of them the same row at two prices) x 2 in the basement.
    expect(slotsOf(group).map((s) => s.alts.length)).toEqual([3, 2]);
    expect(group).toHaveLength(6);
    const prices = group.map((o) => inSlot(o, oKey)!.unitPrice ?? null);
    expect(prices.filter((p) => p === 4.2)).toHaveLength(2);
    expect(prices.filter((p) => p === 5.1)).toHaveLength(2);
  });

  it("caps combinations, and comes apart one flooring at a time", () => {
    const { q: q0, opt, oak, vinyl } = twoAreas();
    let q = startChoices(q0, opt, oak);
    const oKey = q.options[0].lines.find((l) => l.id === oak)!.link!;
    q = addChoice(q, opt, prod("ENG75", "Oak 7.5in", 8), oKey);
    q = addChoice(q, opt, prod("ENG7A", "Oak 7in", 7), oKey);
    q = addChoice(q, opt, prod("ENG8A", "Oak 8in", 9), oKey);
    q = startChoices(q, opt, vinyl);
    const vKey = q.options[0].lines.find((l) => l.id === vinyl)!.link!;
    q = addChoice(q, opt, prod("LAM", "Laminate", 3), vKey);
    expect(choicesOf(q, q.options[0])).toHaveLength(MAX_COMBOS);
    expect(addProblem(q, opt, vKey)).toMatch(/12 combinations/);
    const key = slotsOf(choicesOf(q, q.options[0]))[1].alts[1].key;
    q = removeAlternative(q, q.options[0].choiceGroup!, vKey, key);
    expect(choicesOf(q, q.options[0])).toHaveLength(4);
    // The basement's set is down to one flooring: an ordinary line again.
    expect(slotsOf(choicesOf(q, q.options[0]))).toHaveLength(1);
  });

  it("sets a flooring's rate once for every combination with it, and shares discounts across all (2026-11-30)", () => {
    // Albert: "i jsut need to set the price rate or keep them at standard. No 'combo' pricing for each flooring option".
    const { q: q0, opt, oak, vinyl } = twoAreas();
    let q = startChoices(q0, opt, oak);
    const oKey = q.options[0].lines.find((l) => l.id === oak)!.link!;
    q = addChoice(q, opt, prod("ENG75", "Oak 7.5in", 8), oKey);
    q = startChoices(q, opt, vinyl);
    const vKey = q.options[0].lines.find((l) => l.id === vinyl)!.link!;
    q = addChoice(q, opt, prod("LAM", "Laminate", 3), vKey);
    const group = () => choicesOf(q, q.options[0]);
    const oak5 = (o: (typeof q.options)[number]) => inSlot(o, oKey)!.description.startsWith("Oak 5in");
    const a = group().filter(oak5)[0];
    q = syncChoices(q, updateLine(q, a.id, inSlot(a, oKey)!.id, { unitPrice: 5.5 }));
    expect(group().filter(oak5).map((o) => inSlot(o, oKey)!.unitPrice)).toEqual([5.5, 5.5]);
    expect(group().filter((o) => !oak5(o)).every((o) => inSlot(o, oKey)!.unitPrice !== 5.5)).toBe(true);
    // Back to the standard rate, everywhere.
    q = syncChoices(q, updateLine(q, a.id, inSlot(a, oKey)!.id, { unitPrice: null }));
    expect(group().filter(oak5).every((o) => inSlot(o, oKey)!.unitPrice === null)).toBe(true);
    // A discount added on any combination is on all of them.
    q = syncChoices(q, addDiscount(q, group()[3].id, "Loyalty", 100));
    expect(group().every((o) => o.lines.filter((l) => l.description === "Loyalty").length === 1)).toBe(true);
    q = syncChoices(q, removeDiscount(q, group()[1].id, group()[1].lines.find((l) => l.description === "Loyalty")!.id));
    expect(group().some((o) => o.lines.some((l) => l.description === "Loyalty"))).toBe(false);
  });

  it("drops an accepted price set before once an option has floorings on several installs", () => {
    const { q: q0, opt, oak, vinyl } = twoAreas();
    let q = startChoices(q0, opt, oak);
    q = addLine(q, opt, { ...manualLine("Discounts", "Accepted price discount"), uom: "flat", qty: 1, unitPrice: -500 });
    q = startChoices(q, opt, vinyl);
    const next = syncChoices(q, updateLine(q, opt, q.options[0].lines[0].id, { area: "Main" }));
    expect(next.options[0].lines.some((l) => l.description === "Accepted price discount")).toBe(false);
  });

  it("a new combination on several installs starts with no accepted price of its own", () => {
    const { q: q0, opt, oak, vinyl } = twoAreas();
    let q = startChoices(q0, opt, oak);
    const oKey = q.options[0].lines.find((l) => l.id === oak)!.link!;
    q = startChoices(q, opt, vinyl);
    q = updateLine(q, opt, q.options[0].lines[0].id, {});
    q = addLine(q, opt, { ...manualLine("Discounts", "Accepted price discount"), uom: "flat", qty: 1, unitPrice: -500 });
    q = addChoice(q, opt, prod("ENG75", "Oak 7.5in", 8), oKey);
    expect(q.options[1].lines.some((l) => l.description === "Accepted price discount")).toBe(false);
  });

  it("orders floorings by dragging: the top of each install is shown first, in that order (2026-12-01)", () => {
    const { q: q0, opt, oak, vinyl } = twoAreas();
    let q = startChoices(q0, opt, oak);
    const oKey = q.options[0].lines.find((l) => l.id === oak)!.link!;
    q = addChoice(q, opt, prod("ENG75", "Oak 7.5in", 8), oKey);
    q = startChoices(q, opt, vinyl);
    const vKey = q.options[0].lines.find((l) => l.id === vinyl)!.link!;
    q = addChoice(q, opt, prod("LAM", "Laminate", 3), vKey);
    q = { ...q, options: q.options.map((o, i) => ({ ...o, recommended: i === 0 })) };
    const g = q.options[0].choiceGroup!;
    const names = (x: typeof q, k: string) => slotsOf(choicesOf(x, x.options[0])).find((s) => s.slot === k)!.alts.map((a) => a.line.description);
    // Laminate to the top of the basement: the first combination has it, and the main floor's order holds.
    const lamKey = slotsOf(choicesOf(q, q.options[0])).find((s) => s.slot === vKey)!.alts[1].key;
    const vinylKey = slotsOf(choicesOf(q, q.options[0])).find((s) => s.slot === vKey)!.alts[0].key;
    const r = orderAlternatives(q, g, vKey, [lamKey, vinylKey]);
    expect(names(r, vKey)[0]).toMatch(/^Laminate/);
    expect(names(r, oKey)).toEqual(names(q, oKey));
    expect(choiceLabel(r.options[0])).toMatch(/^Oak 5in.*\+ Laminate/);
    // Recommended stays on the first.
    expect(r.options.map((o) => o.recommended)).toEqual([true, false, false, false]);
    // The options keep the places the group had; nothing else moves.
    expect(new Set(r.options.map((o) => o.id))).toEqual(new Set(q.options.map((o) => o.id)));
  });

  it("orders floorings on one install by option", () => {
    const { q: q0, opt, oak } = twoAreas();
    let q = startChoices(q0, opt, oak);
    q = addChoice(q, opt, prod("ENG75", "Oak 7.5in", 8), q.options[0].lines.find((l) => l.id === oak)!.link);
    const [a, b] = q.options;
    const r = orderOptions(q, a.choiceGroup!, [b.id, a.id]);
    expect(r.options.map((o) => o.id)).toEqual([b.id, a.id]);
  });

  it("puts glue on only the combinations whose flooring is wide", () => {
    const { q: q0, opt, oak } = twoAreas();
    let q = startChoices(q0, opt, oak);
    q = addChoice(q, opt, prod("ENG75", "Oak 7.5in", 8), q.options[0].lines.find((l) => l.id === oak)!.link);
    const g = glueForWidth(q0, q, cat, facts);
    const [narrow, wide] = g.quote.options;
    expect(narrow.lines[0].spec).toBe("ENGINEERED HARDWOOD - T&G");
    expect(wide.lines[0].spec).toMatch(/Glue Assist/);
    // An edit on the narrow one reaches the wide one, whose glue comes straight back.
    const edited = syncChoices(g.quote, updateLine(g.quote, narrow.id, narrow.lines[0].id, { area: "Main and hall" }));
    const again = glueForWidth(g.quote, edited, cat, facts);
    expect(again.quote.options[1].lines[0].spec).toMatch(/Glue Assist/);
    expect(again.quote.options[1].lines[0].area).toBe("Main and hall");
    expect(again.notices).toEqual([]);
  });
});

describe("whole boxes, always (2026-12-01)", () => {
  // Albert: "a standard rule that the boxes always round up to the nearest box if there's a square foot per box".
  const box = { [`rec${"ENG5".padEnd(14, "0")}`]: 25 };
  function one() {
    let q = blankQuote();
    const opt = q.options[0].id;
    q = addLine(q, opt, prod("ENG5", "Oak 5in", 6));
    return { q, opt, id: q.options[0].lines[0].id };
  }

  it("rounds a changed line up to whole boxes, waste kept", () => {
    const { q, opt, id } = one();
    const next = roundToBoxes(q, updateLine(q, opt, id, { qty: 600 }), box);
    // 600 sf + 10% = 660 sf = 26.4 boxes of 25: up to 27 boxes, 675 sf, so 613.64 sf before waste.
    expect(next.options[0].lines[0].qty).toBe(613.64);
    expect(next.options[0].lines[0].waste).toBe(0.1);
    // Already whole: left alone.
    expect(roundToBoxes(next, next, box)).toBe(next);
  });

  it("leaves lines nobody touched, so an older draft never moves", () => {
    const { q, opt, id } = one();
    const old = updateLine(q, opt, id, { qty: 600 });
    expect(roundToBoxes(old, old, box)).toBe(old);
  });

  it("uses the sf per box typed on the line over the catalogue's", () => {
    const { q, opt, id } = one();
    const typed = updateLine(q, opt, id, { qty: 600, boxSf: 20 });
    const next = roundToBoxes(q, typed, box);
    // 660 sf in boxes of 20 = 33 boxes exactly: 600 stays.
    expect(next.options[0].lines[0].qty).toBe(600);
    expect(boxOf(next.options[0].lines[0], box)).toBe(20);
    const back = updateLine(next, opt, id, { boxSf: undefined });
    expect(roundToBoxes(next, back, box).options[0].lines[0].qty).toBe(613.64);
  });

  it("follows an install's new square feet up to whole boxes", () => {
    let q = blankQuote();
    const opt = q.options[0].id;
    q = addLine(q, opt, { ...lineFromEntry(entry("ENGINEERED HARDWOOD - T&G"), "Install", "Crew A"), qty: 800 });
    q = addLine(q, opt, prod("ENG5", "Oak 5in", 6));
    const [install, floor] = q.options[0].lines.map((l) => l.id);
    q = linkMaterial(q, opt, floor, install, facts).quote;
    const moved = updateLine(q, opt, install, { qty: 600 });
    const next = roundToBoxes(q, followInstall(q, moved), box);
    expect(next.options[0].lines[1].qty).toBe(613.64);
  });
});

describe("HST in two parts on the totals (2026-12-01)", () => {
  it("splits HST into materials and the rest, adding up to the option's HST", async () => {
    const { hstSplit, optionTotals } = await import("../src/lib/calc");
    const { setMaterialsHst } = await import("../src/lib/editor/model");
    let q = blankQuote();
    const opt = q.options[0].id;
    q = addLine(q, opt, { ...manualLine("Install", "Install"), qty: 100, unitPrice: 3 });
    q = addLine(q, opt, { ...prod("ENG5", "Oak", 5), qty: 100, waste: 0 });
    q = addLine(q, opt, { ...prod("LAM", "Underpad", 1), qty: 100, waste: 0, noHst: true });
    const lines = () => q.options[0].lines;
    const h = hstSplit(lines(), 0, false);
    // Labour off; one of two material lines charged.
    expect(h.materials).toEqual({ base: 600, hst: 65, taxed: 1, count: 2 });
    expect(h.labour).toEqual({ base: 300, hst: 0, on: false });
    expect(h.materials.hst + h.labour.hst).toBe(optionTotals(lines(), 0, false).hst);
    // The materials tick sets every material line.
    q = setMaterialsHst(q, opt, true);
    expect(hstSplit(lines(), 0, true)).toMatchObject({ materials: { hst: 78, taxed: 2 }, labour: { hst: 39 } });
    q = setMaterialsHst(q, opt, false);
    expect(hstSplit(lines(), 0, true).materials.taxed).toBe(0);
  });
});
