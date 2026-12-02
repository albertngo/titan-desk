import { describe, expect, it } from "vitest";
import { coLineAmount } from "@/lib/calc";
import { CO_KINDS, CO_SECTIONS, coLineProblem, creditTakeOff, discountWords, returnPost, type CoLine } from "@/lib/change/quick";

/** +C/O, the quick change order (Albert, 2026-11-27; three kinds 2026-12-02). Invented numbers only. */

const line = (over: Partial<CoLine> = {}): CoLine => ({ kind: "work", section: "Moulding", entryKey: "rate|x", description: "Quarter round", qty: 42, uom: "lf", rate: 3.5, ourCost: null, reason: "", target: null, ...over });

describe("+C/O lines", () => {
  it("offers the mockup's sections and three kinds", () => {
    expect([...CO_SECTIONS]).toEqual(["Install", "Moulding", "Materials", "Stairs", "Other"]);
    expect([...CO_KINDS]).toEqual(["work", "credit", "discount"]);
  });
  it("adds work and takes off a credit or a discount, to the cent", () => {
    expect(coLineAmount(line())).toBe(147);
    expect(coLineAmount(line({ kind: "credit", qty: 18, rate: 10 }))).toBe(-180);
    expect(coLineAmount(line({ kind: "discount", qty: 1, rate: 250 }))).toBe(-250);
    expect(coLineAmount(line({ qty: 3, rate: 0.333 }))).toBe(1);
  });
  it("refuses a line that can't go on the change, in plain words", () => {
    expect(coLineProblem(line())).toBeNull();
    expect(coLineProblem(line({ section: "Private" }))).toBe("Pick a section for each line.");
    expect(coLineProblem(line({ description: "  " }))).toBe("Each line needs what it is.");
    expect(coLineProblem(line({ qty: 0 }))).toMatch(/quantity above zero/);
    expect(coLineProblem(line({ rate: -5 }))).toMatch(/rate above zero/);
    expect(coLineProblem(line({ qty: 1000, rate: 200 }))).toMatch(/full editor/);
    expect(coLineProblem(line({ kind: "nope" as never }))).toBe("Pick Work, Credit or Discount.");
    expect(coLineProblem(null)).toBe("A line is missing.");
  });
  it("a typed work line must say what it costs us; a card pick carries its own cost", () => {
    expect(coLineProblem(line({ entryKey: null }))).toMatch(/costs us/);
    expect(coLineProblem(line({ entryKey: null, ourCost: 0 }))).toBeNull();
    expect(coLineProblem(line({ entryKey: null, ourCost: 2.1 }))).toBeNull();
    expect(coLineProblem(line({ entryKey: null, ourCost: -1 }))).toMatch(/costs us/);
  });
  it("a credit and a discount need a reason", () => {
    expect(coLineProblem(line({ kind: "credit", entryKey: null }))).toBe("A credit needs a reason.");
    expect(coLineProblem(line({ kind: "credit", entryKey: null, reason: "Den not done" }))).toBeNull();
    expect(coLineProblem(line({ kind: "discount", rate: 100, reason: " " }))).toBe("A discount needs a reason.");
    expect(coLineProblem(line({ kind: "discount", rate: 100, reason: "Delay on our side" }))).toBeNull();
    expect(coLineProblem(line({ kind: "discount", rate: 0, reason: "x" }))).toMatch(/how much/);
    expect(coLineProblem(line({ kind: "credit", entryKey: null, reason: "x", ourCost: -2 }))).toMatch(/below zero/);
  });
  it("a contract credit takes off boxes or its own unit, never both or neither", () => {
    const c = (t: CoLine["target"]) => line({ kind: "credit", reason: "Not needed", target: t });
    expect(coLineProblem(c({ key: "k", boxes: 3, qty: null }))).toBeNull();
    expect(coLineProblem(c({ key: "k", boxes: null, qty: 40 }))).toBeNull();
    expect(coLineProblem(c({ key: "k", boxes: 3, qty: 40 }))).toMatch(/how much comes off/);
    expect(coLineProblem(c({ key: "k", boxes: null, qty: null }))).toMatch(/how much comes off/);
    expect(coLineProblem(c({ key: "k", boxes: 1.5, qty: null }))).toBe("Boxes come back whole.");
    expect(coLineProblem(c({ key: "", boxes: 1, qty: null }))).toBe("Pick the line the credit lowers.");
  });
});

describe("Credits that lower a contract line (2026-12-02)", () => {
  const floor = { qty: 500, waste: 0.1, boxSf: 20 };
  it("three boxes back take 60 sf of what was ordered off, before waste", () => {
    // 3 x 20 sf = 60 sf ordered; the line's qty is before 10% waste, so 60 / 1.1.
    expect(creditTakeOff(floor, { boxes: 3, qty: null })).toEqual({ qty: 54.55, billed: 60.01 });
  });
  it("work not done comes off in its own unit", () => {
    expect(creditTakeOff({ qty: 12, waste: 0, boxSf: null }, { boxes: null, qty: 4 })).toEqual({ qty: 4, billed: 4 });
  });
  it("refuses more than the line has, or boxes on a line with no box size", () => {
    expect(creditTakeOff(floor, { boxes: 40, qty: null })).toBeNull();
    expect(creditTakeOff({ qty: 12, waste: 0, boxSf: null }, { boxes: 1, qty: null })).toBeNull();
    expect(creditTakeOff({ qty: 12, waste: 0, boxSf: null }, { boxes: null, qty: 13 })).toBeNull();
  });
  it("words: the discount line and the ready RETURN post", () => {
    expect(discountWords("  Delay   on our side ")).toBe("Discount · Delay on our side");
    expect(returnPost("PP-1234", "Sam Example", 3, "Oak  Natural (SKU1)")).toBe("RETURN · PP-1234 Sam Example · 3 boxes Oak Natural (SKU1)");
    expect(returnPost(null, null, 1, "Tile")).toBe("RETURN · PP-#### · 1 box Tile");
  });
});
