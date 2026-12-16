import { describe, expect, it } from "vitest";
import { planProgress } from "@/lib/calc";
import { buildingOf, dayBeforeWindow, dayOneDue, dayOnePayment, dayOneText, dayOneWindow } from "@/lib/projects/dayOne";
import type { PaymentRequest } from "@/lib/projects/request";

// The first-day text (Albert, 2026-12-01). Invented numbers and names only.

const stage = (label: string, amount: number, when = "") => ({ label, when, pay: "etransfer" as const, amount });
const req = (over: Partial<PaymentRequest>): PaymentRequest => ({ at: "2026-12-02T13:20:00.000Z", by: "app", as: "office", kind: "dayone", amount: 0, email: false, text: true, test: false, auto: true, ...over });
const to = { contactId: "c1", firstName: "Jane" };
const base = { to, company: "Example Floors", street: "12 Sample St", pm: { name: "Pat Lee", phone: "(555) 010-0000" }, etransfer: "pay@example.com", when: "tomorrow" as const, testFor: null };

describe("when the first-day text goes", () => {
  it("the day before, from 2 pm to 7 pm, Toronto (2026-12-16)", () => {
    expect(dayBeforeWindow(new Date("2026-12-02T18:59:00Z"))).toBe(false); // 1:59 pm EST
    expect(dayBeforeWindow(new Date("2026-12-02T19:20:00Z"))).toBe(true); // 2:20 pm EST, the cron's first run after 2
    expect(dayBeforeWindow(new Date("2026-07-02T18:20:00Z"))).toBe(true); // 2:20 pm EDT
    expect(dayBeforeWindow(new Date("2026-12-02T23:20:00Z"))).toBe(true); // 6:20 pm EST
    expect(dayBeforeWindow(new Date("2026-12-03T00:00:00Z"))).toBe(false); // 7 pm EST
    expect(dayBeforeWindow(new Date("2026-12-02T13:20:00Z"))).toBe(false); // 8:20 am EST
  });

  it("the day before counts the start as tomorrow, and a text sent then stops the morning catch-up", () => {
    const p = { start: "2026-12-03", end: "2026-12-04" };
    expect(dayOneDue(p, [], "2026-12-03", true)).toBe(true); // asked with tomorrow's date on the 2nd
    expect(dayOneDue(p, [], "2026-12-02", true)).toBe(false);
    expect(dayOneDue(p, [req({ at: "2026-12-02T19:20:00.000Z" })], "2026-12-03", true)).toBe(false); // the morning of: already went
  });

  it("the morning-of catch-up: from 8 am to noon, Toronto", () => {
    expect(dayOneWindow(new Date("2026-12-02T12:59:00Z"))).toBe(false); // 7:59 am EST
    expect(dayOneWindow(new Date("2026-12-02T13:20:00Z"))).toBe(true); // 8:20 am EST
    expect(dayOneWindow(new Date("2026-07-02T12:20:00Z"))).toBe(true); // 8:20 am EDT
    expect(dayOneWindow(new Date("2026-12-02T17:00:00Z"))).toBe(false); // noon EST
  });

  it("on the start day only, once, tests and live counted apart", () => {
    const p = { start: "2026-12-02", end: "2026-12-04" };
    expect(dayOneDue(p, [], "2026-12-02", true)).toBe(true);
    expect(dayOneDue(p, [], "2026-12-03", true)).toBe(false);
    expect(dayOneDue({ start: null, end: null }, [], "2026-12-02", true)).toBe(false);
    expect(dayOneDue(p, [req({})], "2026-12-02", true)).toBe(false);
    expect(dayOneDue(p, [req({ test: true })], "2026-12-02", true)).toBe(true);
    expect(dayOneDue(p, [req({ test: true })], "2026-12-02", false)).toBe(false);
    expect(dayOneDue(p, [req({ kind: "deposit" })], "2026-12-02", true)).toBe(true);
  });
});

describe("what it says", () => {
  it("reads the building from the quick form's Notes line", () => {
    expect(buildingOf("Building: Condo / Apartment.")).toBe("condo");
    expect(buildingOf("x\nBuilding: Townhouse.")).toBe("house");
    expect(buildingOf("Building: House.")).toBe("house");
    expect(buildingOf("Building: Commercial.")).toBeNull();
    expect(buildingOf(null)).toBeNull();
    // Quotes → Building Type wins over the old Notes line (2026-12-01).
    expect(buildingOf("Building: House.", "Condo / Apartment")).toBe("condo");
    expect(buildingOf(null, "Townhouse")).toBe("house");
    expect(buildingOf("Building: Condo / Apartment.", null)).toBe("condo");
  });

  it("the payment follows the plan, never the payments", () => {
    const three = planProgress([stage("Deposit", 350), stage("Second", 350), stage("Final", 300)], 1000, 1000);
    expect(dayOnePayment(three, 1)).toEqual({ kind: "second", amount: 350 });
    const two = planProgress([stage("Deposit", 500), stage("Final", 500)], 1000, 0);
    expect(dayOnePayment(two, 1)).toEqual({ kind: "final", amount: 500 });
    const onCompletion = planProgress([stage("On completion", 1000, "completion")], 1000, 0);
    expect(dayOnePayment(onCompletion, 1)).toBeNull();
    expect(dayOnePayment(null, 1)).toBeNull();
  });

  it("a condo gets the elevator time and no driveway line", () => {
    const m = dayOneText({ ...base, building: "condo", payment: { kind: "second", amount: 350 } }).message;
    expect(m).toContain("Hi Jane, it's Example Floors. Tomorrow is the first day of your flooring project at 12 Sample St");
    expect(m).toContain("Unless otherwise stated, our crew will arrive at your booked elevator time.");
    expect(m).not.toContain("driveway");
    expect(m).toContain("Pat Lee is your project manager: (555) 010-0000.");
    expect(m).toContain("Reminder: your second payment of $350.00 is due by the end of tomorrow. You can e-transfer it to pay@example.com. If you've already sent it, thank you, and please ignore this part.");
    // The PM, then the reminder under it.
    expect(m.indexOf("project manager")).toBeLessThan(m.indexOf("Reminder:"));
  });

  it("a house gets close to 10:30 and the driveway; unknown gets both arrival times", () => {
    const house = dayOneText({ ...base, building: "house", payment: { kind: "final", amount: 500 } }).message;
    expect(house).toContain("Unless otherwise stated, our crew will arrive close to 10:30 am.");
    expect(house).toContain("Please have the driveway cleared for our truck to back in and offload, or for the bin to be dropped if there is one.");
    expect(house).toContain("Reminder: your final payment of $500.00 will be due when we finish.");
    const unknown = dayOneText({ ...base, building: null, payment: null }).message;
    expect(unknown).toContain("booked elevator time for a condo or apartment, or close to 10:30 am for a house or townhome");
    expect(unknown).toContain("For a house or townhome, please have the driveway cleared");
    expect(unknown).not.toContain("Reminder:");
    expect(unknown).toContain("If there is furniture or anything else you'd like us to cover, please mention it to the crew.");
    expect(unknown).toContain("Please have the rooms and the walkway cleared as much as possible");
  });

  it("the morning-of catch-up says today", () => {
    const m = dayOneText({ ...base, when: "today", building: "condo", payment: { kind: "second", amount: 350 } }).message;
    expect(m).toContain("Hi Jane, it's Example Floors. Today is the first day of your flooring project at 12 Sample St");
    expect(m).toContain("Reminder: your second payment of $350.00 is due by the end of today.");
  });

  it("a test says whose job it is for", () => {
    expect(dayOneText({ ...base, building: null, payment: null, testFor: "Jane Doe" }).message.startsWith("[Test for Jane Doe] Hi Jane")).toBe(true);
  });
});
