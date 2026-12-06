import { describe, expect, it } from "vitest";
import { lineCost, lineTotal } from "../src/lib/calc";
import { LINE } from "../src/lib/airtable/fields";
import { manualLine } from "../src/lib/editor/model";
import { fillTypedLine, isTypedPriced, setTypedFigures, typedFormProblem, typedLabourCost, typedSplit, type TypedForm } from "../src/lib/editor/typedLine";
import { cleanEditorQuote, lineFields } from "../src/lib/quotes/savePlan";
import { typedLines } from "../src/lib/catalog/typed";

const form = (over: Partial<TypedForm> = {}): TypedForm => ({
  description: "Level the hallway",
  uom: "sqft",
  qty: 100,
  contractor: "Crew A",
  labourCost: 1,
  materialCost: 0.5,
  labourPrice: 2,
  materialPrice: 1,
  ...over,
});

describe("typed lines: labor + material (2026-12-06)", () => {
  it("the popup's four figures make the line's unit price and cost", () => {
    const l = fillTypedLine(manualLine("Install"), form());
    expect(l.description).toBe("Level the hallway");
    expect(l.contractor).toBe("Crew A");
    expect(l.unitPrice).toBe(3);
    expect(l.costOverride).toBe(1.5);
    expect(l.materialPrice).toBe(1);
    expect(l.materialCost).toBe(0.5);
    expect(lineTotal(l)).toBe(300);
    expect(lineCost(l)).toBe(150);
    expect(typedSplit(l)).toMatchObject({ labourPrice: 2, materialPrice: 1, labourCost: 1, materialCost: 0.5 });
  });

  it("labor only keeps no material figure", () => {
    const l = fillTypedLine(manualLine("Install"), form({ materialCost: null, materialPrice: null }));
    expect(l.unitPrice).toBe(2);
    expect(l.materialPrice).toBeUndefined();
    expect(l.materialCost).toBeUndefined();
  });

  it("a line typed before reads as all labor, and typing a box keeps the other", () => {
    const old = { ...manualLine("Install"), unitPrice: 5, costOverride: 3 };
    expect(typedSplit(old)).toMatchObject({ labourPrice: 5, materialPrice: null, labourCost: 3, materialCost: null });
    const next = setTypedFigures(old, { materialPrice: 2 });
    expect(next.unitPrice).toBe(7);
    expect(typedSplit(next)).toMatchObject({ labourPrice: 5, materialPrice: 2 });
  });

  it("a whole-line cost from before is replaced when a cost is typed here", () => {
    const old = { ...manualLine("Install"), unitPrice: 5, manualCost: 200, qty: 100 };
    expect(typedSplit(old).labourCost).toBeNull();
    const next = setTypedFigures(old, { labourCost: 1.25 });
    expect(next.manualCost).toBeNull();
    expect(next.costOverride).toBe(1.25);
  });

  it("clearing both boxes on a side leaves that side blank", () => {
    const l = fillTypedLine(manualLine("Install"), form());
    const next = setTypedFigures(l, { labourCost: null, materialCost: null });
    expect(next.costOverride).toBeNull();
    expect(next.materialCost).toBeUndefined();
  });

  it("the popup asks for words, a price and, for staff, a cost", () => {
    expect(typedFormProblem(form(), true)).toBeNull();
    expect(typedFormProblem(form({ description: " " }), true)).toMatch(/Describe/);
    expect(typedFormProblem(form({ labourPrice: null, materialPrice: null }), true)).toMatch(/price/);
    expect(typedFormProblem(form({ labourCost: null, materialCost: null }), true)).toMatch(/cost/);
    expect(typedFormProblem(form({ labourCost: null, materialCost: null }), false)).toBeNull();
    expect(typedFormProblem(form({ labourCost: 0, materialCost: null }), true)).toBeNull();
    expect(typedFormProblem(form({ materialPrice: -1 }), true)).toMatch(/below zero/);
  });

  it("only priced typed lines split; exclusions, notes and discounts don't", () => {
    expect(isTypedPriced(manualLine("Install"))).toBe(true);
    expect(isTypedPriced(manualLine("Exclusions"))).toBe(false);
    expect(isTypedPriced({ ...manualLine("Discounts"), qty: 1 })).toBe(false);
  });

  it("the payout's labour is the unit cost less the material", () => {
    expect(typedLabourCost({ costOverride: 1.5, materialCost: 0.5 })).toBe(1);
    expect(typedLabourCost({ costOverride: null })).toBeNull();
  });

  it("saves the material and the contractor on a typed line, and cleans them back", () => {
    const l = fillTypedLine(manualLine("Install"), form());
    const f = lineFields(l, 1);
    expect(f[LINE.materialPrice]).toBe(1);
    expect(f[LINE.materialCost]).toBe(0.5);
    expect(f[LINE.typedContractor]).toBe("Crew A");
    const q = cleanEditorQuote({ options: [{ id: "opt_1", name: "A", lines: [l] }] });
    const back = q.options[0].lines[0];
    expect(back.materialPrice).toBe(1);
    expect(back.materialCost).toBe(0.5);
    expect(back.contractor).toBe("Crew A");
  });

  it("a card line never writes a typed contractor", () => {
    const l = { ...manualLine("Install"), sourceKind: "rate" as const, sourceId: "recRATE0000000001", contractor: "Crew A" };
    expect(lineFields(l, 1)[LINE.typedContractor]).toBeNull();
  });

  it("a saved-for-review typed line carries its material cost apart", () => {
    const l = fillTypedLine(manualLine("Install"), form());
    const [t] = typedLines([{ lines: [{ ...l, sourceKind: "manual", hasSource: false } as never] }]);
    expect(t.cost).toBe(1.5);
    expect(t.materialCost).toBe(0.5);
  });
});

describe("the note / source of a typed line's cost (2026-12-06)", () => {
  it("is kept on the line, saved and cleaned back, and blank stays absent", () => {
    const l = fillTypedLine(manualLine("Install"), form({ costSource: "  Supplier quote #12  " }));
    expect(l.costSource).toBe("Supplier quote #12");
    expect(lineFields(l, 1)[LINE.typedCostSource]).toBe("Supplier quote #12");
    const back = cleanEditorQuote({ options: [{ id: "opt_1", name: "A", lines: [l] }] }).options[0].lines[0];
    expect(back.costSource).toBe("Supplier quote #12");
    expect(fillTypedLine(manualLine("Install"), form({ costSource: " " })).costSource).toBeUndefined();
  });
  it("is never written for a card line", () => {
    const l = { ...manualLine("Install"), sourceKind: "rate" as const, sourceId: "recRATE0000000001", costSource: "x" };
    expect(lineFields(l, 1)[LINE.typedCostSource]).toBeNull();
  });
});
