import { describe, expect, it } from "vitest";
import { compareFinal, notReadyYet, type FinalFigures } from "@/lib/projects/finalNumbers";

/** Quoted against final (2026-12-07). Invented numbers only. */

const fig = (over: Partial<FinalFigures> = {}): FinalFigures & { revenue: number; profit: number } => ({
  revenue: 11300,
  labour: 3000,
  flooringMaterial: 4000,
  otherCosts: 0,
  nfmProfit: 0,
  nfmGuessed: 0,
  profit: 2500,
  creditLost: 0,
  unloggedReturns: 0,
  costsComplete: true,
  ...over,
} as FinalFigures & { revenue: number; profit: number });

describe("when the numbers show", () => {
  it("only once the job is finished and Costs Complete is ticked", () => {
    expect(notReadyYet(false, fig())).toMatch(/finished/);
    expect(notReadyYet(true, null)).toMatch(/Project Financials row/);
    expect(notReadyYet(true, fig({ costsComplete: false }))).toMatch(/Costs Complete/);
    expect(notReadyYet(true, { ...fig(), profit: null })).toMatch(/no revenue or profit/);
    expect(notReadyYet(true, fig())).toBeNull();
  });
});

describe("quoted against final", () => {
  const now = { subtotal: 10000, total: 11300, cost: 7000, labourCost: 3200 };

  it("puts Notion's revenue before HST and compares profit and margin", () => {
    const c = compareFinal(now, [], fig(), []);
    expect(c.quoted).toEqual({ price: 10000, cost: 7000, profit: 3000, margin: 30 });
    expect(c.final).toEqual({ price: 10000, cost: 7500, profit: 2500, margin: 25 });
    expect(c.difference).toEqual({ profit: -500, marginPts: -5 });
  });

  it("takes sent change orders off to find the first quote, and the reasons add up to the difference", () => {
    const costs = [
      { cost: 150, quoted: null, why: "Re-order (our error)", made: "added" as const, name: "Boxes" },
      { cost: 50, quoted: null, why: null, made: "added" as const, name: "Bin" },
      { cost: 260, quoted: 200, why: null, made: "outside" as const, name: "Plywood" },
    ];
    const c = compareFinal(now, [{ price: 1000, cost: 600 }], fig({ creditLost: 40 }), costs);
    expect(c.quoted).toEqual({ price: 9000, cost: 6400, profit: 2600, margin: 28.9 });
    expect(c.changes.count).toBe(1);
    expect(c.quotedNow.profit).toBe(3000);
    expect(c.difference.profit).toBe(-100);
    const by = Object.fromEntries(c.reasons.map((r) => [r.label, r.profit]));
    expect(by["Change orders (1)"]).toBe(400);
    expect(by["Labour paid against labour quoted"]).toBe(200);
    expect(by["Costs added: Re-order (our error)"]).toBe(-150);
    expect(by["Costs added: Added, planned"]).toBe(-50);
    expect(by["Outside materials against what was quoted"]).toBe(-60);
    expect(by["Credit lost on unlogged returns"]).toBe(-40);
    expect(c.reasons.reduce((a, r) => a + r.profit, 0)).toBeCloseTo(-100, 2);
    expect(Math.abs(c.reasons[0].profit)).toBeGreaterThanOrEqual(Math.abs(c.reasons.at(-1)!.profit));
  });

  it("names a price collected off the contract", () => {
    const c = compareFinal(now, [], fig({ revenue: 11526, profit: 3200 }), []);
    expect(c.reasons.find((r) => r.label === "Collected above the contract")?.profit).toBe(200);
  });
});
