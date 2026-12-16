import { describe, expect, it } from "vitest";
import { optionTotals } from "../src/lib/calc";
import {
  acceptedIsSet,
  acceptedReason,
  addDiscount,
  addLine,
  addOption,
  blankQuote,
  buildCatalogue,
  discountAmountFrom,
  holdAccepted,
  releaseAccepted,
  AGREED_ADJUSTMENT,
  lineFromEntry,
  manualLine,
  PRICE_ADJUSTMENT,
  priceCeiling,
  removeDiscount,
  resetAccepted,
  setAcceptedPrice,
  setAcceptedReason,
  setAcceptedTotal,
  setMarginTarget,
  setOptionHst,
  totalCeiling,
  setServiceLevel,
  setTotalDiscount,
  settleContractor,
  updateDiscount,
  updateLine,
  type EditorQuote,
} from "../src/lib/editor/model";
import { CONTRACTOR_LINE, discountOffered, grossOf, isContractorLine, priceForMargin, priceSummary } from "../src/lib/pricing/discounts";
import { blendTotals } from "../src/lib/quotes/blend";
import { SERVICE_LEVELS } from "../src/lib/pricing/service";
import { cleanEditorQuote } from "../src/lib/quotes/savePlan";
import type { RateRow } from "../src/lib/quotes/types";

// INVENTED rates and amounts only: this repo is public.

/** One option, $1,000 of work costing $600. */
function withWork(): { q: EditorQuote; id: string } {
  const q = blankQuote();
  const id = q.options[0].id;
  return { id, q: addLine(q, id, { ...manualLine("Install", "Work"), qty: 100, unitPrice: 10, costOverride: 6 }) };
}
const subtotal = (q: EditorQuote) => optionTotals(q.options[0].lines, q.discountRate, q.showHst).subtotal;
const summary = (q: EditorQuote) => priceSummary(q.options[0].lines, q.discountRate, q.showHst);

describe("discount items (Albert, 2026-11-04)", () => {
  it("are lines in the Discounts section priced below zero, counted like any other line", () => {
    const { q, id } = withWork();
    const r = addDiscount(q, id, "Senior", 100);
    const line = r.options[0].lines.find((l) => l.section === "Discounts");
    expect(line).toMatchObject({ description: "Senior", qty: 1, uom: "flat", unitPrice: -100, sourceKind: "manual", lineType: "Other" });
    expect(subtotal(r)).toBe(900);
    expect(summary(r)).toMatchObject({ gross: 1000, itemsTotal: 100, adjustment: 0, subtotal: 900, totalDiscountPct: 10, pinned: false });
  });

  it("can be several, renamed, re-priced and removed, and survive the save's cleaning", () => {
    const { q, id } = withWork();
    let r = addDiscount(addDiscount(q, id, "Senior", 100), id, "Referral", 50);
    const [a, b] = r.options[0].lines.filter((l) => l.section === "Discounts");
    r = updateDiscount(r, id, a.id, { label: "Senior discount", amount: 120 });
    expect(subtotal(r)).toBe(830);
    r = removeDiscount(r, id, b.id);
    expect(r.options[0].lines.filter((l) => l.section === "Discounts").map((l) => [l.description, l.unitPrice])).toEqual([["Senior discount", -120]]);
    const cleaned = cleanEditorQuote(JSON.parse(JSON.stringify(r)));
    expect(cleaned?.options[0].lines.find((l) => l.description === "Senior discount")).toMatchObject({ section: "Discounts", unitPrice: -120 });
  });

  it("take dollars only, never a percent (Albert, 2026-11-04)", () => {
    expect(discountAmountFrom("$250")).toBe(250);
    expect(discountAmountFrom("1,250.50")).toBe(1250.5);
    expect(discountAmountFrom("5%")).toBeNull();
    expect(discountAmountFrom("0")).toBeNull();
    expect(discountAmountFrom("abc")).toBeNull();
  });

  it("stay put while the accepted price moves its own adjustment around them", () => {
    const { q, id } = withWork();
    let r = addDiscount(q, id, "Senior", 100);
    r = setAcceptedPrice(r, id, 810);
    expect(subtotal(r)).toBe(810);
    expect(r.discountRate).toBe(0); // the option's own line, never the version's rate (2026-11-04)
    expect(summary(r)).toMatchObject({ itemsTotal: 100, adjustment: 90, totalDiscountPct: 19, pinned: true });
    // Listed for the totals as the customer reads it, after the items, in dollars.
    expect(summary(r).items.map((x) => [x.label, x.amount, x.accepted])).toEqual([["Senior", 100, false], ["Discount", 90, true]]);
    // Adding a discount item with an accepted price set keeps the accepted price.
    r = addDiscount(r, id, "Referral", 50);
    expect(subtotal(r)).toBe(810);
    expect(summary(r).itemsTotal).toBe(150);
  });
});

describe("Financials' Discount offered (Albert, 2026-11-29)", () => {
  const offered = (q: EditorQuote, i = 0) => discountOffered(q.options[i].lines, optionTotals(q.options[i].lines, q.discountRate, q.showHst));

  it("counts the option's own discount lines, not only a version-wide rate", () => {
    const { q, id } = withWork();
    expect(offered(q)).toEqual({ amount: 0, before: 1000, pct: 0 });
    expect(offered(addDiscount(q, id, "Senior", 100))).toEqual({ amount: 100, before: 1000, pct: 10 });
  });

  it("counts the accepted price discount, and an old version rate on top", () => {
    const { q, id } = withWork();
    const r = setAcceptedPrice(addDiscount(q, id, "Senior", 100), id, 850);
    expect(offered(r)).toMatchObject({ amount: 150, before: 1000, pct: 15 });
    expect(offered({ ...addDiscount(q, id, "Senior", 100), discountRate: 0.1 })).toMatchObject({ amount: 190, before: 1000 });
  });

  it("adds up across the options ticked into blended Financials", () => {
    const { q, id } = withWork();
    const two = addOption(addDiscount(q, id, "Senior", 100));
    const id2 = two.options[1].id;
    const r = addLine(two, id2, { ...manualLine("Install", "Work"), qty: 100, unitPrice: 10, costOverride: 6 });
    const lines = r.options.flatMap((o) => o.lines);
    const t = blendTotals(r.options.map((o) => optionTotals(o.lines, r.discountRate, r.showHst)));
    expect(discountOffered(lines, t)).toEqual({ amount: 100, before: 2000, pct: 5 });
  });
});

describe("the accepted price card's three boxes (2026-11-04)", () => {
  it("land the price from a total discount percent, counting the discount items", () => {
    const { q, id } = withWork();
    const r = setTotalDiscount(addDiscount(q, id, "Senior", 100), id, 15);
    expect(subtotal(r)).toBe(850);
    expect(summary(r).totalDiscountPct).toBe(15);
  });

  it("land the price from a margin percent on the cost", () => {
    const { q, id } = withWork();
    const r = setMarginTarget(q, id, 25);
    expect(subtotal(r)).toBe(800); // 600 / 0.75
    expect(summary(r).marginPct).toBe(25);
  });

  it("reset clears all three: no discount rate, no adjustment line, the items kept", () => {
    const { q, id } = withWork();
    const below = setAcceptedPrice(addDiscount(q, id, "Senior", 100), id, 700);
    expect(acceptedIsSet(below, below.options[0])).toBe(true);
    const r = resetAccepted(below, id);
    expect(r.discountRate).toBe(0);
    expect(acceptedIsSet(r, r.options[0])).toBe(false);
    expect(subtotal(r)).toBe(900);
    // An older quote's above-list adjustment line comes off too.
    const old = addLine(q, id, { ...manualLine("Private", PRICE_ADJUSTMENT), uom: "flat", qty: 1, unitPrice: 200 });
    expect(acceptedIsSet(old, old.options[0])).toBe(true);
    const r2 = resetAccepted(old, id);
    expect(r2.options[0].lines.some((l) => l.section === "Private")).toBe(false);
    expect(subtotal(r2)).toBe(1000);
  });

  it("never mark the price up: above what the slider and discounts make is refused (Albert, 2026-11-04)", () => {
    const { q, id } = withWork();
    const withItem = addDiscount(q, id, "Senior", 100);
    expect(priceCeiling(withItem, id)).toBe(900);
    expect(setAcceptedPrice(withItem, id, 950)).toBe(withItem);
    expect(setTotalDiscount(withItem, id, 5)).toBe(withItem); // 5% off 1000 is 950: above 900
    expect(setMarginTarget(withItem, id, 50)).toBe(withItem); // 1200: above
    expect(subtotal(setAcceptedPrice(withItem, id, 900))).toBe(900);
  });
});

describe("the 20% margin minimum (2026-11-04)", () => {
  it("is the lowest price before HST that keeps 20% on the cost, rounded up to the cent", () => {
    expect(priceForMargin(600)).toBe(750);
    expect(priceForMargin(100.01)).toBe(125.02); // 125.0125 rounds up, never under
    expect(priceForMargin(0)).toBeNull();
    const { q } = withWork();
    expect(summary(q).minPrice).toBe(750);
  });
});

const RATE: RateRow = {
  id: "recRate0000000000",
  labourType: "Install",
  spec: "CLICK PLANK",
  contractor: "Crew A",
  uom: "sqft",
  rate: 2,
  cost: 1.2,
  minCharge: null,
  defaultWaste: null,
  materialGroup: null,
  defaultMaterial: null,
} as RateRow;

describe("Contractor pricing (Albert, 2026-11-04)", () => {
  const card = buildCatalogue([RATE], []);
  const withCard = () => {
    const q = blankQuote();
    const id = q.options[0].id;
    return { id, q: addLine(q, id, { ...lineFromEntry(card[0], "Install"), qty: 500 }) };
  };

  it("sits left of Standard and Premium on the slider", () => {
    expect(SERVICE_LEVELS).toEqual(["Contractor", "Standard", "Premium"]);
  });

  it("takes 10% off the whole option as one discount line, at Standard card prices", () => {
    const { q, id } = withCard();
    const prem = setServiceLevel(q, id, "Premium", card).quote;
    const r = setServiceLevel(prem, id, "Contractor", card).quote;
    const lines = r.options[0].lines;
    expect(lines.find((l) => l.section === "Install")?.unitPriceSnap).toBe(2); // the card, not Premium's +15%
    expect(lines.find((l) => isContractorLine(l))).toMatchObject({ description: CONTRACTOR_LINE, section: "Discounts", unitPrice: -100 });
    expect(subtotal(r)).toBe(900);
    // Back to Standard: the line goes.
    const s = setServiceLevel(r, id, "Standard", card).quote;
    expect(s.options[0].lines.some((l) => isContractorLine(l))).toBe(false);
    expect(subtotal(s)).toBe(1000);
  });

  it("follows the list price as lines change, and leaves other levels alone", () => {
    const { q, id } = withCard();
    const r = setServiceLevel(q, id, "Contractor", card).quote;
    const install = r.options[0].lines.find((l) => l.section === "Install")!;
    const more = settleContractor(updateLine(r, id, install.id, { qty: 1000 }));
    expect(more.options[0].lines.find((l) => isContractorLine(l))?.unitPrice).toBe(-200);
    expect(grossOf(more.options[0].lines)).toBe(2000);
    expect(settleContractor(more)).toBe(more); // nothing moved: the same quote back
    expect(settleContractor(q)).toBe(q);
  });

  it("does not move an accepted price: the adjustment absorbs the slider", () => {
    const { q, id } = withCard();
    const accepted = setAcceptedPrice(q, id, 850);
    const r = setServiceLevel(accepted, id, "Contractor", card).quote;
    expect(subtotal(r)).toBe(850);
    expect(summary(r).itemsTotal).toBe(100);
    const p = setServiceLevel(r, id, "Premium", card).quote;
    expect(subtotal(p)).toBe(850);
    // Reset reads the slider and the discounts again.
    expect(subtotal(resetAccepted(p, id))).toBe(1150);
  });

  it("holds the price through a slider move that needs a markup, and asks first (2026-11-21)", () => {
    const { q, id } = withCard();
    const accepted = setAcceptedPrice(q, id, 950);
    const moved = settleContractor(setServiceLevel(accepted, id, "Contractor", card).quote); // 900 before the accepted discount
    expect(moved.options[0].lines.some((l) => l.section === "Private")).toBe(false);
    const r = holdAccepted(accepted, moved);
    expect(r.refused).toBeNull();
    expect(subtotal(r.quote)).toBe(950);
    expect(r.quote.options[0].lines.find((l) => l.description === PRICE_ADJUSTMENT)).toMatchObject({ section: "Private", unitPrice: 50 });
    expect(r.confirm).toEqual([expect.objectContaining({ optionId: id, markup: true, hstChanged: false })]);
    expect(r.confirm[0].after.adjustment).toBe(50);
  });

  it("saves as Contractor", () => {
    const { q, id } = withCard();
    const r = setServiceLevel(q, id, "Contractor", card).quote;
    expect(cleanEditorQuote(JSON.parse(JSON.stringify(r)))?.options[0].serviceLevel).toBe("Contractor");
  });
});

describe("a flat card row starts at one (Albert, 2026-11-04); every row since 2026-11-06", () => {
  it("puts a bin in at quantity 1 from the editor's picker, and a measured row at 1 too", () => {
    const bin = { ...RATE, id: "recRateBin0000000", labourType: "Disposal", spec: "Bin", uom: "flat", rate: 400, cost: 250 } as RateRow;
    const [binEntry, installEntry] = buildCatalogue([bin, RATE], []).sort((a) => (a.kind === "rate" && a.uom === "flat" ? -1 : 1));
    expect(lineFromEntry(binEntry, "Disposal")).toMatchObject({ qty: 1, uom: "flat", unitPriceSnap: 400 });
    expect(lineFromEntry(installEntry, "Install").qty).toBe(1);
  });
});

describe("the accepted price is held, firmly (Albert, 2026-11-04)", () => {
  // INVENTED: $1,000 of work costing $600, accepted at $900.
  const held = () => {
    const { q, id } = withWork();
    return { id, q: setAcceptedPrice(q, id, 900) };
  };
  const apply = (before: EditorQuote, next: EditorQuote) => holdAccepted(before, settleContractor(next));

  it("keeps the price while a discount item comes and goes; the margin and total discount move", () => {
    const { q, id } = held();
    let r = addDiscount(q, id, "Senior", 50);
    expect(subtotal(r)).toBe(900);
    expect(summary(r)).toMatchObject({ itemsTotal: 50, adjustment: 50, totalDiscountPct: 10, pinned: true });
    r = removeDiscount(r, id, r.options[0].lines.find((l) => l.description === "Senior")!.id);
    expect(subtotal(r)).toBe(900);
  });

  it("keeps the price across any line change, the accepted discount taking it up", () => {
    const { q, id } = held();
    const work = q.options[0].lines.find((l) => l.description === "Work")!;
    const bigger = apply(q, updateLine(q, id, work.id, { qty: 120 }));
    expect(bigger.refused).toBeNull();
    expect(subtotal(bigger.quote)).toBe(900);
    expect(summary(bigger.quote).adjustment).toBe(300);
    const extra = apply(bigger.quote, addLine(bigger.quote, id, { ...manualLine("Prep", "Patch"), qty: 1, uom: "flat", unitPrice: 75 }));
    expect(subtotal(extra.quote)).toBe(900);
  });

  it("keeps the price locked when a change takes the list under it, with a private markup to confirm (2026-11-21)", () => {
    const { q, id } = held();
    const work = q.options[0].lines.find((l) => l.description === "Work")!;
    const smaller = apply(q, updateLine(q, id, work.id, { qty: 80 })); // 800 before the accepted discount
    expect(smaller.refused).toBeNull();
    expect(subtotal(smaller.quote)).toBe(900);
    expect(smaller.confirm).toEqual([expect.objectContaining({ optionId: id, markup: true })]);
    const tooMuch = apply(q, addDiscount(q, id, "Senior", 150));
    expect(subtotal(tooMuch.quote)).toBe(900);
    expect(tooMuch.confirm[0].markup).toBe(true);
    // Reset takes the markup off with the rest.
    expect(resetAccepted(tooMuch.quote, id).options[0].lines.some((l) => l.description === PRICE_ADJUSTMENT)).toBe(false);
  });

  it("asks nothing for a change the accepted discount takes up on its own", () => {
    const { q, id } = held();
    expect(apply(q, addDiscount(q, id, "Senior", 50)).confirm).toEqual([]);
  });

  it("refuses only when nothing priced is left to hold the price on", () => {
    const { q, id } = held();
    const work = q.options[0].lines.find((l) => l.description === "Work")!;
    const r = apply(q, updateLine(q, id, work.id, { include: false }));
    expect(r.refused).toMatchObject({ optionId: id, price: 900 });
    expect(r.quote).toBe(q);
  });

  it("pins a price typed at the price as it stands, and lets the accepted price itself be set, reset or cleared", () => {
    const { q, id } = withWork();
    const same = setAcceptedPrice(q, id, 1000);
    expect(acceptedIsSet(same, same.options[0])).toBe(true);
    // Pinned at the full price, a new discount item is held with a markup, behind the confirmation.
    const pinned = apply(same, addDiscount(same, id, "Senior", 50));
    expect(subtotal(pinned.quote)).toBe(1000);
    expect(pinned.confirm[0].markup).toBe(true);
    // A bigger list price is absorbed: still 1,000.
    const work = same.options[0].lines.find((l) => l.description === "Work")!;
    expect(subtotal(apply(same, updateLine(same, id, work.id, { qty: 110 })).quote)).toBe(1000);
    const { q: h, id: hid } = held();
    expect(subtotal(apply(h, setAcceptedPrice(h, hid, 850)).quote)).toBe(850);
    expect(subtotal(apply(h, resetAccepted(h, hid)).quote)).toBe(1000);
  });

  it("holds each option apart: a change on one never moves another's accepted price", () => {
    const { q, id } = held();
    const two = addOption(q);
    const id2 = two.options[1].id;
    const both = setAcceptedPrice(addLine(two, id2, { ...manualLine("Install", "Other"), qty: 10, unitPrice: 100 }), id2, 700);
    const work = both.options[0].lines.find((l) => l.description === "Work")!;
    const r = apply(both, updateLine(both, id, work.id, { qty: 150 }));
    expect(r.quote.options.map((o) => optionTotals(o.lines, r.quote.discountRate, r.quote.showHst).subtotal)).toEqual([900, 700]);
  });
});

describe("the accepted price is what the customer pays, HST included (Albert, 2026-11-21)", () => {
  // INVENTED: $1,000 of work costing $600, every line taxed: $1,130 with HST.
  const total = (q: EditorQuote) => optionTotals(q.options[0].lines, q.discountRate, q.options[0].showHst ?? q.showHst).total;
  const taxed = () => {
    const { q, id } = withWork();
    return { id, q: setOptionHst(q, id, true) };
  };

  it("lands the total typed, HST and all, with the pre-tax discount line taking it up", () => {
    const { q, id } = taxed();
    expect(totalCeiling(q, id)).toBe(1130);
    const r = setAcceptedTotal(q, id, 1017);
    expect(total(r)).toBe(1017);
    expect(subtotal(r)).toBe(900);
    expect(acceptedIsSet(r, r.options[0])).toBe(true);
  });

  it("lands an awkward total to the cent, or the nearest one HST's rounding reaches", () => {
    const { q, id } = taxed();
    for (const want of [1000, 999.99, 1050.55, 1129.99, 0.01]) expect(Math.abs(total(setAcceptedTotal(q, id, want)) - want)).toBeLessThanOrEqual(0.01);
    expect(total(setAcceptedTotal(q, id, 1000))).toBe(1000);
  });

  it("takes the total as it is when HST is off, and counts HST on a taxed material", () => {
    const { q, id } = withWork();
    const off = setOptionHst(q, id, false);
    expect(total(setAcceptedTotal(off, id, 900))).toBe(900);
    const mat = addLine(off, id, { ...manualLine("Materials", "Oak"), qty: 1, uom: "flat", unitPrice: 500, costOverride: 300 });
    expect(totalCeiling(mat, id)).toBe(1565); // 1,500 + 13% of the 500 of material
    const r = setAcceptedTotal(mat, id, 1465);
    expect(total(r)).toBe(1465);
    expect(subtotal(r)).toBe(1400);
  });

  it("refuses a total above what the slider and discounts make", () => {
    const { q, id } = taxed();
    expect(setAcceptedTotal(q, id, 1130.01)).toBe(q);
  });

  it("holds the total, not the price before HST, when HST is turned on", () => {
    const { id, q } = withWork();
    const off = setAcceptedTotal(setOptionHst(q, id, false), id, 950);
    const r = holdAccepted(off, setOptionHst(off, id, true));
    expect(r.refused).toBeNull();
    expect(total(r.quote)).toBe(950);
    expect(subtotal(r.quote)).toBeLessThan(950);
  });

  it("asks before HST turned on takes the HST out of the price before HST", () => {
    const { id, q } = withWork();
    const off = setAcceptedTotal(setOptionHst(q, id, false), id, 950);
    const r = holdAccepted(off, setOptionHst(off, id, true));
    expect(r.confirm).toEqual([expect.objectContaining({ optionId: id, total: 950, hstChanged: true, markup: false })]);
    expect(r.confirm[0].before).toMatchObject({ subtotal: 950, hst: 0 });
    expect(r.confirm[0].after.hst).toBeGreaterThan(0);
  });

  it("keeps the total when HST is turned off, the price before HST going up through the private markup", () => {
    const { q, id } = taxed();
    const held = setAcceptedTotal(q, id, 1100);
    const r = holdAccepted(held, setOptionHst(held, id, false));
    expect(r.refused).toBeNull();
    expect(total(r.quote)).toBe(1100);
    expect(subtotal(r.quote)).toBe(1100);
    expect(r.quote.options[0].lines.find((l) => l.description === PRICE_ADJUSTMENT)?.unitPrice).toBe(100);
    expect(r.confirm).toEqual([expect.objectContaining({ hstChanged: true, markup: true })]);
    expect(r.confirm[0].after.marginPct).toBeGreaterThan(r.confirm[0].before.marginPct!);
  });

  it("keeps the reason on the accepted discount while the markup is on", () => {
    const { q, id } = taxed();
    const held = setAcceptedReason(setAcceptedTotal(q, id, 1100), id, "Fall promotion");
    const r = holdAccepted(held, setOptionHst(held, id, false));
    expect(acceptedReason(r.quote.options[0])).toBe("Fall promotion");
  });
});

describe("a change prices from the contract, not a held price (2026-12-16)", () => {
  // INVENTED: $1,000 of work costing $600, accepted at $900 with a reason; then a change adds to it.
  const change = () => {
    const { q, id } = withWork();
    const accepted = setAcceptedReason(setAcceptedPrice(q, id, 900), id, "Fall promotion");
    return { id, q: releaseAccepted(accepted) };
  };
  const apply = (before: EditorQuote, next: EditorQuote) => holdAccepted(before, settleContractor(next));

  it("keeps the agreed discount in dollars, read by the customer as before, but no longer holds the price", () => {
    const { q, id } = change();
    const line = q.options[0].lines.find((l) => l.section === "Discounts")!;
    expect(line).toMatchObject({ description: "Discount · Fall promotion", unitPrice: -100 });
    expect(subtotal(q)).toBe(900);
    expect(acceptedIsSet(q, q.options[0])).toBe(false);
    expect(summary(q).pinned).toBe(false);
    // More work on the change moves what the customer pays, the discount staying where it was.
    const work = q.options[0].lines.find((l) => l.description === "Work")!;
    const more = apply(q, updateLine(q, id, work.id, { qty: 130 }));
    expect(more.refused).toBeNull();
    expect(subtotal(more.quote)).toBe(1200);
    expect(more.quote.options[0].lines.find((l) => l.section === "Discounts")!.unitPrice).toBe(-100);
  });

  it("still holds an accepted price typed on the change itself", () => {
    const { q, id } = change();
    const typed = setAcceptedPrice(q, id, 850);
    const work = typed.options[0].lines.find((l) => l.description === "Work")!;
    expect(subtotal(apply(typed, updateLine(typed, id, work.id, { qty: 130 })).quote)).toBe(850);
  });

  it("turns an old above-list adjustment into an ordinary private line, and leaves a quote with neither as it is", () => {
    const { q, id } = withWork();
    const up = addLine(q, id, { ...manualLine("Private", PRICE_ADJUSTMENT), qty: 1, uom: "flat", unitPrice: 50 });
    const r = releaseAccepted(up);
    expect(r.options[0].lines.find((l) => l.section === "Private")).toMatchObject({ description: AGREED_ADJUSTMENT, unitPrice: 50 });
    expect(acceptedIsSet(r, r.options[0])).toBe(false);
    expect(releaseAccepted(q)).toBe(q);
  });
});
