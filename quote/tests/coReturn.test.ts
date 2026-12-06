import { describe, expect, it } from "vitest";
import { coReturnRequest, ppDigits, returnWhat, whyWords } from "../src/lib/change/coReturn";

// Invented numbers only (quote/CLAUDE.md rule 4).
const ID = "11111111-2222-4333-8444-555555555555";
const base = { projectNumber: "PP-123", lightspeedId: ID, boxes: 2, boxSf: 20.5, what: "Sample Oak 7in" };

describe("A +C/O credit's Lightspeed return", () => {
  it("reads the PP digits", () => {
    expect(ppDigits("PP-123")).toBe("123");
    expect(ppDigits("pp 45")).toBe("45");
    expect(ppDigits("PP9")).toBe("9");
    expect(ppDigits("Q-123")).toBeNull();
    expect(ppDigits(null)).toBeNull();
    expect(ppDigits("PP-1234567")).toBeNull();
  });

  it("builds square feet from whole boxes and the box size", () => {
    expect(coReturnRequest(base)).toEqual({ ok: true, req: { pp: "123", product_id: ID, sf: 41, what: "Sample Oak 7in" } });
    expect(coReturnRequest({ ...base, boxes: 3, boxSf: 19.33 })).toMatchObject({ ok: true, req: { sf: 57.99 } });
  });

  it("refuses what Make would refuse, with a reason", () => {
    expect(coReturnRequest({ ...base, projectNumber: null })).toEqual({ ok: false, why: "the job has no PP number yet" });
    expect(coReturnRequest({ ...base, lightspeedId: "abc" }).ok).toBe(false);
    expect(coReturnRequest({ ...base, boxSf: null }).ok).toBe(false);
    expect(coReturnRequest({ ...base, boxes: 1.5 }).ok).toBe(false);
    expect(coReturnRequest({ ...base, boxes: 300, boxSf: 20 }).ok).toBe(false);
    expect(coReturnRequest({ ...base, what: '  "\\ ' }).ok).toBe(false);
  });

  it("keeps the words to one plain line", () => {
    expect(returnWhat('Oak "Natural"\n7in \\ wide')).toBe("Oak Natural 7in wide");
    expect(returnWhat("x".repeat(200))).toHaveLength(160);
    expect(coReturnRequest({ ...base, lightspeedId: ID.toUpperCase() })).toMatchObject({ ok: true, req: { product_id: ID } });
  });

  it("says Make's reasons in staff words", () => {
    expect(whyWords("no pack")).toMatch(/pack sale/);
    expect(whyWords("not on the pack")).toMatch(/wasn't on the pack/);
    expect(whyWords("something else")).toBe("something else");
  });
});
