import { describe, expect, it } from "vitest";
import { SEND_ORDER, pickerCount, pickerGroups, startTab, tabsFor } from "../src/lib/phone/tabs";

/* The quote page's tabs on a phone (Albert, 2026-11-29; vault 05_decisions/2026-11-29-quote-page-phone-tabs). */

describe("quote page tabs on a phone", () => {
  it("opens on Options every time, except a job page, which belongs to Customer", () => {
    expect(startTab(undefined)).toBe("options");
    expect(startTab("recOPT00000000001")).toBe("options");
    expect(startTab("analysis")).toBe("options");
    for (const job of ["rooms", "sheet", "photos", "payouts"]) expect(startTab(job)).toBe("customer");
  });

  it("shows four tabs to staff, Chat only with a GHL contact, and Options and Customer in Customer view", () => {
    expect(tabsFor({ customer: false, chat: true })).toEqual(["options", "customer", "send", "chat"]);
    expect(tabsFor({ customer: false, chat: false })).toEqual(["options", "customer", "send"]);
    expect(tabsFor({ customer: true, chat: true })).toEqual(["options", "customer"]);
  });

  it("puts the Send tab to-do first, then the records", () => {
    const order = Object.entries(SEND_ORDER).sort((a, b) => a[1] - b[1]).map(([k]) => k);
    expect(order).toEqual(["send", "accept", "billing", "change", "accepted", "sendHistory", "editLog"]);
  });

  it("says which option is on screen and how many there are (Albert: \"For sharif, I only see one option\")", () => {
    expect(pickerCount(1, 5)).toBe("Option 2 of 5");
    expect(pickerCount(0, 1)).toBe("Option 1 of 1");
    expect(pickerCount(-1, 5)).toBe("5 options");
    expect(pickerCount(-1, 1)).toBe("1 option");
  });

  it("puts a divider between flooring and stairs options, and none when there is one scope", () => {
    const f = (id: string, scope: string) => ({ id, scope });
    expect(pickerGroups([f("a", "Flooring"), f("b", "Flooring"), f("c", "Stairs")]).map((g) => [g.scope, g.items.map((i) => i.id)])).toEqual([
      ["Flooring", ["a", "b"]],
      ["Stairs", ["c"]],
    ]);
    expect(pickerGroups([f("a", "Flooring"), f("b", "Flooring")])).toEqual([{ scope: null, items: [f("a", "Flooring"), f("b", "Flooring")] }]);
    expect(pickerGroups([])).toEqual([]);
  });
});
