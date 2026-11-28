import { describe, expect, it } from "vitest";
import { addStaffTime, applyViewTime, parseTimeReport, readStaffTime, readViewTime, staffSeconds } from "../src/lib/activity/time";

/* Invented people and tokens only (quote/CLAUDE.md rule 4). */

const TOKEN = "b".repeat(32);
const at = (iso: string) => new Date(iso);

describe("the customer's time on the page (2026-11-28)", () => {
  it("takes a well-formed report and refuses anything else", () => {
    expect(parseTimeReport({ token: TOKEN, visit: "abc12345", seconds: 42.4, options: { "0": 30, "3": 12, x: 5, "1": -2 } })).toEqual({
      token: TOKEN,
      visit: "abc12345",
      seconds: 42,
      options: { "0": 30, "3": 12 },
    });
    expect(parseTimeReport({ token: "short", visit: "abc12345", seconds: 4 })).toBeNull();
    expect(parseTimeReport({ token: TOKEN, visit: "a b", seconds: 4 })).toBeNull();
    expect(parseTimeReport({ token: TOKEN, visit: "abc12345", seconds: 0 })).toBeNull();
    // An option can't claim more than the visit, and a visit is capped at 12 hours.
    expect(parseTimeReport({ token: TOKEN, visit: "abc12345", seconds: 10, options: { "0": 99 } })!.options).toEqual({ "0": 10 });
    expect(parseTimeReport({ token: TOKEN, visit: "abc12345", seconds: 1e9 })!.seconds).toBe(43200);
  });

  it("keeps the larger running total per visit, so a repeated or late report never counts twice", () => {
    const one = applyViewTime(null, { visit: "visitAAA", seconds: 60, options: { "0": 60 } }, "iPhone", at("2026-11-28T15:00:00Z"));
    expect(one.minutes).toBe(1);
    const two = applyViewTime(one.json, { visit: "visitAAA", seconds: 150, options: { "0": 90, "2": 60 } }, "iPhone", at("2026-11-28T15:02:30Z"));
    const late = applyViewTime(two.json, { visit: "visitAAA", seconds: 90, options: { "0": 70 } }, "iPhone", at("2026-11-28T15:03:00Z"));
    expect(late.minutes).toBe(2.5);
    expect(readViewTime(late.json).visits).toEqual([{ id: "visitAAA", at: "2026-11-28T15:00:00.000Z", last: "2026-11-28T15:03:00.000Z", device: "iPhone", s: 150, o: { "0": 90, "2": 60 } }]);
    // A second visit adds to the total.
    const next = applyViewTime(late.json, { visit: "visitBBB", seconds: 30, options: {} }, "Mac", at("2026-11-29T10:00:00Z"));
    expect(next.minutes).toBe(3);
    expect(readViewTime(next.json).visits.map((v) => v.device)).toEqual(["iPhone", "Mac"]);
  });

  it("reads a blank or broken field as no visits", () => {
    expect(readViewTime(null)).toEqual({ visits: [] });
    expect(readViewTime("not json")).toEqual({ visits: [] });
  });
});

describe("staff time (2026-11-28: stored only)", () => {
  const PAT = "pat.quoter@example.com";
  const LEE = "lee.quoter@example.com";

  it("trusts 1 to 600 whole seconds a report", () => {
    expect(staffSeconds(60.4)).toBe(60);
    expect(staffSeconds(5000)).toBe(600);
    expect(staffSeconds(0)).toBeNull();
    expect(staffSeconds("60")).toBeNull();
  });

  it("adds each report to the person, as before sending while a Draft and after once not", () => {
    let t = addStaffTime(null, PAT, 60, true, at("2026-11-28T14:00:00Z"));
    t = addStaffTime(t.json, PAT, 60, true, at("2026-11-28T14:01:00Z"));
    t = addStaffTime(t.json, LEE, 90, true, at("2026-11-28T14:05:00Z"));
    expect(t.minutesBeforeSend).toBe(3.5);
    t = addStaffTime(t.json, PAT, 30, false, at("2026-11-28T14:10:00Z"));
    expect(t.minutesBeforeSend).toBe(3.5);
    expect(readStaffTime(t.json).people[PAT]).toEqual({ draft: 120, after: 30, sittings: 1, first: "2026-11-28T14:00:00.000Z", last: "2026-11-28T14:10:00.000Z" });
  });

  it("counts a new sitting after a 15 minute gap", () => {
    let t = addStaffTime(null, PAT, 60, true, at("2026-11-28T14:00:00Z"));
    t = addStaffTime(t.json, PAT, 60, true, at("2026-11-28T14:14:00Z"));
    t = addStaffTime(t.json, PAT, 60, true, at("2026-11-28T16:00:00Z"));
    expect(readStaffTime(t.json).people[PAT].sittings).toBe(2);
  });
});
