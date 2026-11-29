import { describe, expect, it } from "vitest";
import { isLocked, looksForWorkingDraft, quoteHref, screenFor } from "../src/lib/quotes/screen";

/* One screen for a quote (Albert, 2026-11-29; vault 05_decisions/2026-11-29-quote-one-screen). */

describe("which screen a version opens on", () => {
  it("opens the editor for a draft and for a sent quote (its save starts the next draft)", () => {
    expect(screenFor({ status: "Draft", changeNo: null })).toBe("editor");
    expect(screenFor({ status: "Sent", changeNo: null })).toBe("editor");
    expect(screenFor({ status: "Superseded", changeNo: null })).toBe("editor");
    expect(screenFor({ status: "Draft", changeNo: 2 })).toBe("editor");
  });

  it("keeps the accepted quote and a change that has gone out locked", () => {
    expect(screenFor({ status: "Accepted", changeNo: null, acceptance: { cancelled: false } })).toBe("view");
    expect(screenFor({ status: "Won", changeNo: null, acceptance: {} })).toBe("view");
    expect(screenFor({ status: "Sent", changeNo: 1 })).toBe("view");
    expect(isLocked({ status: "Superseded", changeNo: 1 })).toBe(true);
  });

  it("treats a cancelled acceptance as not accepted", () => {
    expect(screenFor({ status: "Sent", changeNo: null, acceptance: { cancelled: { at: "x", by: "x", reason: "x" } } })).toBe("editor");
  });

  it("looks for the working draft only from an ordinary version that has gone out", () => {
    expect(looksForWorkingDraft({ status: "Sent", changeNo: null })).toBe(true);
    expect(looksForWorkingDraft({ status: "Draft", changeNo: null })).toBe(false);
    expect(looksForWorkingDraft({ status: "Sent", changeNo: 1 })).toBe(false);
    expect(looksForWorkingDraft({ status: "Sent", changeNo: null, acceptance: { cancelled: false } })).toBe(false);
  });
});

describe("the old edit links", () => {
  it("forward to /q/<id> keeping the option, swap and copy they asked for", () => {
    expect(quoteHref("recA")).toBe("/q/recA");
    expect(quoteHref("recA", { opt: "recOPT" })).toBe("/q/recA?opt=recOPT");
    expect(quoteHref("recA", { swap: "recS", copy: "recC", all: "1" })).toBe("/q/recA?swap=recS&copy=recC&all=1");
    expect(quoteHref("recA", { opt: ["recX", "recY"], other: "drop" })).toBe("/q/recA?opt=recX");
    expect(quoteHref("recA", { opt: "" })).toBe("/q/recA");
  });
});
