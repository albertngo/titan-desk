import { describe, expect, it } from "vitest";
import { assignBody, followBody, ownerMissedWords, ownerStep } from "../src/lib/send/owner";

/* Invented ids only (quote/CLAUDE.md rule 4). */
const ME = "userAAAAAAAAAA01";
const OTHER = "userBBBBBBBBBB02";
const THIRD = "userCCCCCCCCCC03";

describe("the sender on the GHL contact (2026-12-07)", () => {
  it("assigns the sender when nobody is assigned", () => {
    expect(ownerStep({ assignedTo: null, followers: [] }, ME)).toEqual({ kind: "assign", userId: ME });
    expect(ownerStep({ assignedTo: null, followers: [OTHER] }, ME)).toEqual({ kind: "assign", userId: ME });
  });

  it("does nothing when the sender is already assigned", () => {
    expect(ownerStep({ assignedTo: ME, followers: [] }, ME)).toEqual({ kind: "none", why: "assigned" });
  });

  it("adds the sender as a follower when someone else is assigned, never replacing them", () => {
    expect(ownerStep({ assignedTo: OTHER, followers: [] }, ME)).toEqual({ kind: "follow", userId: ME });
    expect(ownerStep({ assignedTo: OTHER, followers: [THIRD] }, ME)).toEqual({ kind: "follow", userId: ME });
  });

  it("does nothing when the sender already follows", () => {
    expect(ownerStep({ assignedTo: OTHER, followers: [THIRD, ME] }, ME)).toEqual({ kind: "none", why: "following" });
  });

  it("refuses anything that isn't a GHL user id", () => {
    expect(() => ownerStep({ assignedTo: null, followers: [] }, "")).toThrow();
    expect(() => ownerStep({ assignedTo: null, followers: [] }, "a\"b")).toThrow();
  });

  it("builds exactly the bodies Make's assign and follow routes accept", () => {
    expect(assignBody(ME)).toBe(`{"assignedTo":"${ME}"}`);
    expect(followBody(ME)).toBe(`{"followers":["${ME}"]}`);
    expect(assignBody(ME)).toMatch(/^\{"assignedTo":"[A-Za-z0-9]{10,40}"\}$/);
    expect(followBody(ME)).toMatch(/^\{"followers":\["[A-Za-z0-9]{10,40}"\]\}$/);
  });

  it("tells the sender what to do by hand when GHL couldn't be changed", () => {
    expect(ownerMissedWords({ kind: "assign", userId: ME }, "Sam", "no answer")).toMatch(/Assign it in GHL/);
    expect(ownerMissedWords({ kind: "follow", userId: ME }, "Sam", "no answer")).toMatch(/Add them in GHL/);
    expect(ownerMissedWords({ kind: "none", why: "assigned" }, "Sam", "x")).toBe("");
  });
});
