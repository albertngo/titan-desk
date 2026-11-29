import { describe, expect, it } from "vitest";
import { optionTotals } from "../src/lib/calc";
import { blendDiscountRate, blendedIds, blendTitle, blendTotals, canTick } from "../src/lib/quotes/blend";

/* Blended Financials (Albert, 2026-11-29; vault 05_decisions/2026-11-29-quote-blended-financials-ticks). Invented numbers. */

const line = (unitPrice: number, cost: number, qty = 100) => ({ section: "Install", qty, unitPrice, costOverride: cost, include: true, hasSource: true }) as never;

describe("blended Financials", () => {
  it("adds the ticked options up and works the margin out again from the sums", () => {
    const a = optionTotals([line(5, 3)], 0, true);
    const b = optionTotals([line(10, 8, 50)], 0, true);
    const t = blendTotals([a, b]);
    expect(t.subtotal).toBe(a.subtotal + b.subtotal);
    expect(t.cost).toBe(a.cost + b.cost);
    expect(t.total).toBe(a.total + b.total);
    expect(t.marginPct).toBe(Math.round(((t.subtotal - t.cost) / t.subtotal) * 1000) / 10);
  });

  it("gives no margin for nothing priced, and no discount rate without a price", () => {
    expect(blendTotals([]).marginPct).toBeNull();
    expect(blendDiscountRate(blendTotals([]))).toBe(0);
  });

  it("always includes accepted options, never Not offered ones, and drops ticks for options that are gone", () => {
    const opts = [{ id: "a", accepted: true }, { id: "b" }, { id: "c", notOffered: true }, { id: "d" }];
    expect(blendedIds(opts, [])).toEqual(["a"]);
    expect(blendedIds(opts, ["d", "c", "gone"])).toEqual(["a", "d"]);
    expect(canTick(opts[0])).toBe(false);
    expect(canTick(opts[1])).toBe(true);
    expect(canTick(opts[2])).toBe(false);
  });

  it("names the blend", () => {
    expect(blendTitle(1)).toBe("Blended: 1 option");
    expect(blendTitle(3)).toBe("Blended: 3 options");
  });
});
