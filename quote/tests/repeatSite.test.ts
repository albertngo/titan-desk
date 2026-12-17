import { describe, expect, it } from "vitest";
import { hasNewer, holdStill, newerHolds, sameSiteQuotes, takenByAnother, type SiblingQuote } from "../src/lib/link/repeatSite";
import { customerRefresh } from "../src/lib/link/refresh";
import { parseNewQuote } from "../src/lib/link/newQuote";

const q = (id: string, siteAddress: string | null, createdTime: string, won = false): SiblingQuote => ({ id, quoteNumber: `Q-${id}`, versionId: `v${id}`, siteAddress, won, createdTime });
const old = q("1", "12 Example Crt", "2026-01-01T00:00:00Z", true);
const later = q("2", "99 Sample Ave", "2026-06-01T00:00:00Z");

describe("a repeat customer's address (2026-12-17)", () => {
  it("finds the quotes whose site is the contact's address, ignoring case and Crt/Court", () => {
    expect(sameSiteQuotes("12 example court", [old, later]).map((x) => x.id)).toEqual(["1"]);
    expect(sameSiteQuotes(null, [old])).toEqual([]);
    expect(sameSiteQuotes("12 Example Crt #4", [old])).toEqual([]);
  });

  it("doesn't copy a contact address that is another quote's site", () => {
    expect(takenByAnother("99 Sample Ave", { id: "1", siteAddress: "12 Example Crt" }, [old, later])).toBe(true);
    expect(takenByAnother("99 Sample Ave", { id: "3", siteAddress: null }, [old, later])).toBe(true);
    // The quote that has it already, or an address nobody has.
    expect(takenByAnother("99 Sample Ave", { id: "2", siteAddress: "99 Sample Ave" }, [old, later])).toBe(false);
    expect(takenByAnother("5 Other Rd", { id: "3", siteAddress: null }, [old, later])).toBe(false);
  });

  it("an older quote stays put when the contact moves on; a new one waits", () => {
    const contact = { firstName: null, lastName: null, phone: null, email: null, address: "99 Sample Ave", city: "Town" };
    const copy = { firstName: null, lastName: null, phone: null, email: null, siteAddress: "12 Example Crt", siteCity: "Town", addressStatus: "Unconfirmed", projectNumber: null };
    expect(customerRefresh(copy, contact, null, true)).toEqual({});
    expect(customerRefresh(copy, contact, null, false).siteAddress).toBe("99 Sample Ave");
  });

  it("only the newest quote follows the contact, so a Not known yet quote leaves the older ones alone", () => {
    const fresh = q("3", null, "2026-09-01T00:00:00Z");
    expect(hasNewer(later, [old, later, fresh])).toBe(true);
    expect(holdStill("5 Other Rd", later, [old, later, fresh])).toBe(true);
    expect(holdStill("5 Other Rd", fresh, [old, later, fresh])).toBe(false);
  });

  it("a won job's address isn't pushed over a newer quote's site", () => {
    expect(newerHolds("99 Sample Ave", old, [old, later])).toBe(true);
    expect(newerHolds("12 Example Crt", old, [old, later])).toBe(false);
    expect(newerHolds("12 Example Crt", later, [old, later])).toBe(false);
  });
});

describe("New quote's site choice", () => {
  const base = { timing: "Not sure", building: "House", contactId: "abcdef123456" };
  it("defaults to the contact's address, as before", () => {
    const r = parseNewQuote({ ...base, addressConfirmed: true });
    expect(r.ok && r.value.site).toBe("same");
    expect(r.ok && r.value.addressConfirmed).toBe(true);
  });
  it("a new site needs its street", () => {
    expect(parseNewQuote({ ...base, site: "new", newSite: { address: " " } }).ok).toBe(false);
    const r = parseNewQuote({ ...base, site: "new", newSite: { address: "5 Other Rd", city: "Town" } });
    expect(r.ok && r.value.newSite).toEqual({ address: "5 Other Rd", city: "Town" });
  });
  it("not known yet is never confirmed", () => {
    const r = parseNewQuote({ ...base, site: "unknown", addressConfirmed: true });
    expect(r.ok && r.value.addressConfirmed).toBe(false);
  });
});
