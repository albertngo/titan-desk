import { describe, expect, it } from "vitest";
import { autoBought, boughtOutside, externalIdOf, externalKey, externalMark, externalPlan, keyId, nextBought, wantedExternal, type ExternalSource } from "@/lib/costs/external";
import { changeItems, entryTotals, type LogOption } from "@/lib/change/log";
import { addedBy, COST_CATEGORIES, COST_WHYS, plusCostProblem } from "@/lib/costs/plusCost";

/** Materials bought outside Lightspeed, the Changes log and +Cost (Albert, 2026-12-02). Invented numbers only. */

const mat = (over: Partial<ExternalSource> = {}): ExternalSource => ({
  lineType: "Material",
  section: "Materials",
  include: true,
  qty: 10,
  waste: null,
  unitPrice: null,
  unitPriceSnap: 5,
  unitCostSnap: 3,
  costOverride: null,
  manualCost: null,
  minChargeSnap: null,
  sourceKind: "manual",
  sourceId: null,
  description: "OSB 5/8",
  hasSource: false,
  ...over,
});

describe("Which lines are bought outside (2026-12-06: Stock is automatic, on every line)", () => {
  it("blank or Stock is stock, whatever the line came from", () => {
    expect(boughtOutside(mat())).toBe(false);
    expect(boughtOutside(mat({ sourceKind: "rate", sourceId: "recAAAAAAAAAAAAAA" }))).toBe(false);
    expect(boughtOutside(mat({ bought: "Stock" }))).toBe(false);
    expect(autoBought()).toBe("Stock");
  });
  it("Outside on any line, in any section", () => {
    expect(boughtOutside(mat({ bought: "Outside" }))).toBe(true);
    expect(boughtOutside(mat({ sourceKind: "product", sourceId: "recBBBBBBBBBBBBBB", bought: "Outside" }))).toBe(true);
    expect(boughtOutside(mat({ section: "Install", lineType: "Install", bought: "Outside" }))).toBe(true);
  });
  it("only included lines with a quantity, never a credit", () => {
    expect(boughtOutside(mat({ bought: "Outside", include: false }))).toBe(false);
    expect(boughtOutside(mat({ bought: "Outside", qty: 0 }))).toBe(false);
    expect(boughtOutside(mat({ bought: "Outside", unitPriceSnap: -5 }))).toBe(false);
  });
  it("the editor's chip toggles Stock (auto) and Outside", () => {
    expect(nextBought(undefined)).toBe("Outside");
    expect(nextBought("Stock")).toBe("Outside");
    expect(nextBought("Outside")).toBeUndefined();
  });
});

describe("The External lines a contract wants", () => {
  it("one per material, at the quote's cost, the same key added up", () => {
    const w = wantedExternal([{ name: "Main floor", lines: [mat({ bought: "Outside" }), mat({ bought: "Outside", qty: 5 }), mat()] }]);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ name: "OSB 5/8", quoted: 45, reason: null });
    expect(w[0].id).toBe(keyId(externalKey("Main floor", mat({ bought: "Outside" }))));
  });
  it("a C/O line carries its reason", () => {
    const w = wantedExternal([{ name: "Main floor", lines: [mat({ bought: "Outside", changeKind: "Work", clientNote: "Subfloor soft by the door" })] }]);
    expect(w[0].reason).toBe("C/O work: Subfloor soft by the door");
  });
  it("the key ignores case and spacing, and the id is 8 hex", () => {
    expect(externalKey(" Main  Floor", mat({ description: "osb  5/8" }))).toBe(externalKey("main floor", mat()));
    expect(keyId("anything")).toMatch(/^[0-9a-f]{8}$/);
  });
  it("the mark in Notes reads back for this quote only", () => {
    const m = externalMark("recQQQQQQQQQQQQQQ", "0a1b2c3d");
    expect(externalIdOf(`${m} Bought outside`, "recQQQQQQQQQQQQQQ")).toBe("0a1b2c3d");
    expect(externalIdOf(`${m} Bought outside`, "recZZZZZZZZZZZZZZ")).toBeNull();
  });
});

describe("What to do in Project Costs", () => {
  const want = (id: string, quoted: number) => ({ id, name: id, quoted, reason: null });
  const has = (id: string, quoted: number | null, over: { paid?: boolean; otherProject?: boolean } = {}) => ({ pageId: `p-${id}`, id, quoted, paid: false, otherProject: false, ...over });
  it("creates new ones, updates moved ones, zeroes gone ones", () => {
    const steps = externalPlan([want("a", 10), want("b", 20)], [has("b", 15), has("c", 30)]);
    expect(steps.map((s) => s.kind)).toEqual(["create", "update", "zero"]);
  });
  it("a second run does nothing", () => {
    expect(externalPlan([want("a", 10)], [has("a", 10)])).toEqual([]);
    expect(externalPlan([], [has("c", 0)])).toEqual([]);
  });
  it("never touches a paid line or one on another project", () => {
    expect(externalPlan([want("a", 99)], [has("a", 10, { paid: true })])).toEqual([]);
    expect(externalPlan([], [has("a", 10, { otherProject: true })])).toEqual([]);
  });
});

describe("The Changes log", () => {
  const before: LogOption[] = [{ name: "Main", lines: [mat({ sourceKind: "product", sourceId: "recBBBBBBBBBBBBBB", description: "Oak (SKU1)", qty: 100, unitPriceSnap: 6, unitCostSnap: 4 })] }];
  it("a credit that lowered a line shows the price and cost that came off", () => {
    const after: LogOption[] = [{ name: "Main", lines: [{ ...before[0].lines[0], qty: 80, changeKind: "Credit", clientNote: "One box not needed" }] }];
    const items = changeItems(before, after);
    expect(items).toEqual([{ kind: "Credit", description: "Oak (SKU1)", reason: "One box not needed", price: -120, cost: -80 }]);
    expect(entryTotals(items)).toEqual({ price: -120, cost: -80 });
  });
  it("added work and a discount count whole; an unchanged earlier C/O line is not counted again", () => {
    const earlier = mat({ changeKind: "Work", description: "OSB 5/8" });
    const after: LogOption[] = [{ name: "Main", lines: [...before[0].lines, earlier, mat({ section: "Discounts", lineType: "Other", description: "Discount · Delay", qty: 1, unitPrice: -200, unitPriceSnap: null, unitCostSnap: null, changeKind: "Discount" })] }];
    const items = changeItems([{ name: "Main", lines: [...before[0].lines, earlier] }], after);
    expect(items).toEqual([{ kind: "Discount", description: "Discount · Delay", reason: "", price: -200, cost: 0 }]);
  });
});

describe("+Cost", () => {
  const ok = { amount: 120, category: "Materials (External)", why: null, note: "OSB" };
  it("offers Notion's own words, Labor left to payout cards", () => {
    expect(COST_CATEGORIES).not.toContain("Labor");
    expect([...COST_WHYS]).toEqual(["Extra Given", "Re-order (our error)", "Work Order", "Goodwill"]);
  });
  it("refuses in plain words", () => {
    expect(plusCostProblem(ok)).toBeNull();
    expect(plusCostProblem({ ...ok, why: "Extra Given" })).toBeNull();
    expect(plusCostProblem({ ...ok, amount: 0 })).toMatch(/above zero/);
    expect(plusCostProblem({ ...ok, amount: 60_000 })).toMatch(/Notion/);
    expect(plusCostProblem({ ...ok, category: "Labor" })).toMatch(/what kind/);
    expect(plusCostProblem({ ...ok, why: "Because" })).toMatch(/why/);
    expect(plusCostProblem({ ...ok, note: " " })).toMatch(/what it was for/);
    expect(plusCostProblem(null)).toBe("Nothing to add.");
  });
});

describe("who added a cost (2026-12-06)", () => {
  it("reads the name from the Notes the app writes, old wording and new", () => {
    expect(addedBy("quote-cost:recABC/1a2b3c4d Added with Cost on +C/O in the quote app by Sam Lee. OSB 5/8 x4, Home Depot")).toBe("Sam Lee");
    expect(addedBy("quote-cost:recABC/1a2b3c4d Added with +Cost in the quote app by a@b.ca. Dump fee")).toBe("a@b.ca");
    expect(addedBy("quote-cost:recABC/1a2b3c4d Added with +Cost in the quote app by Sam Lee.")).toBe("Sam Lee");
  });
  it("is null when the line wasn't added in the app", () => {
    expect(addedBy("Typed in Notion")).toBeNull();
    expect(addedBy("")).toBeNull();
  });
});
