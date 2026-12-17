import { describe, expect, it } from "vitest";
import { camOlderThanJob, customerRefresh, type CustomerCopy, type LiveContact, projectPickup, wonContactFix, wonOutside, wonSiteRefresh } from "../src/lib/link/refresh";

// INVENTED people and addresses only: this repo is public.
const copy = (o: Partial<CustomerCopy> = {}): CustomerCopy => ({
  firstName: "Jane",
  lastName: "Doe",
  phone: "416-555-0199",
  email: "jane@example.com",
  siteAddress: "1 Old Rd",
  siteCity: "Oldtown",
  addressStatus: "Unconfirmed",
  projectNumber: null,
  ...o,
});
const contact = (o: Partial<LiveContact> = {}): LiveContact => ({
  firstName: "Jane",
  lastName: "Doe",
  phone: "+14165550199",
  email: "JANE@example.com",
  address: "1 Old Rd",
  city: "Oldtown",
  ...o,
});

describe("bringing a quote's customer copy up to date from GHL", () => {
  it("changes nothing when GHL says the same thing, however it is written", () => {
    expect(customerRefresh(copy(), contact({ address: " 1 old rd " }), null)).toEqual({});
  });

  it("follows the contact's name, phone and email", () => {
    expect(customerRefresh(copy(), contact({ firstName: "Janet", phone: "(905) 555-0100", email: "j@example.com" }), null)).toEqual({
      firstName: "Janet",
      phone: "905-555-0100",
      email: "j@example.com",
    });
  });

  it("follows the contact's address while it is unconfirmed", () => {
    expect(customerRefresh(copy(), contact({ address: "12 Example St", city: "Newtown" }), { address: "1 Old Rd", city: "Oldtown" })).toEqual({
      siteAddress: "12 Example St",
      siteCity: "Newtown",
    });
  });

  it("marks an address that arrives later as unconfirmed", () => {
    expect(customerRefresh(copy({ siteAddress: null, siteCity: null, addressStatus: "No address" }), contact({ address: "12 Example St" }), null)).toEqual({
      siteAddress: "12 Example St",
      siteCity: "Oldtown",
      addressStatus: "Unconfirmed",
    });
  });

  it("follows the opportunity, not the contact, once the site is confirmed", () => {
    const c = copy({ addressStatus: "Confirmed" });
    // The customer moved house: the confirmed job site does not move with them.
    expect(customerRefresh(c, contact({ address: "99 Home Ave" }), { address: "1 Old Rd", city: "Oldtown" })).toEqual({});
    expect(customerRefresh(c, contact(), { address: "5 Site Cres", city: null })).toEqual({ siteAddress: "5 Site Cres" });
  });

  it("leaves the address alone once won: the Notion project owns it", () => {
    expect(customerRefresh(copy({ projectNumber: "PP-412" }), contact({ address: "12 Example St", firstName: "Janet" }), null)).toEqual({ firstName: "Janet" });
  });

  it("never blanks a value GHL is missing, and does nothing without GHL", () => {
    expect(customerRefresh(copy(), contact({ firstName: null, phone: null, email: null, address: null, city: null }), null)).toEqual({});
    expect(customerRefresh(copy({ addressStatus: "Confirmed" }), null, null)).toEqual({});
  });
});

describe("an accepted quote picks up its Notion project (2026-10-27)", () => {
  const blank = { projectNumber: null, notionProjectUrl: null };

  it("copies the PP number and the Notion page Make wrote back onto the opportunity", () => {
    expect(projectPickup(blank, { projectNumber: "PP-412", notionUrl: "https://www.notion.so/Titan-Project-abc123" })).toEqual({ projectNumber: "PP-412", notionProjectUrl: "https://www.notion.so/Titan-Project-abc123" });
    expect(projectPickup(blank, { projectNumber: "pp 77", notionUrl: null })).toEqual({ projectNumber: "PP-77" });
    // Notion's 2026 page links (app.notion.com/p/…), once the PP number is already there.
    expect(projectPickup({ projectNumber: "PP-77", notionProjectUrl: null }, { projectNumber: "PP-77", notionUrl: "https://app.notion.com/p/abc123" })).toEqual({ notionProjectUrl: "https://app.notion.com/p/abc123" });
    // The job's CompanyCam link, when the quote has none; never over one it has, never a look-alike.
    expect(projectPickup(blank, { projectNumber: null, notionUrl: null, companyCamUrl: "https://app.companycam.com/projects/123" })).toEqual({ companyCamUrl: "https://app.companycam.com/projects/123" });
    expect(projectPickup({ ...blank, companyCamUrl: "https://app.companycam.com/projects/9" }, { projectNumber: null, notionUrl: null, companyCamUrl: "https://app.companycam.com/projects/123" })).toEqual({});
    expect(projectPickup(blank, { projectNumber: null, notionUrl: "https://app.notion.com.evil.example/p/x", companyCamUrl: "https://evil.example/app.companycam.com/" })).toEqual({});
  });

  it("fills blanks only, and takes only what looks right", () => {
    expect(projectPickup({ projectNumber: "PP-400", notionProjectUrl: null }, { projectNumber: "PP-412", notionUrl: null })).toEqual({});
    expect(projectPickup(blank, { projectNumber: "412", notionUrl: "http://example.com/x" })).toEqual({});
    expect(projectPickup(blank, { projectNumber: "Q-1234", notionUrl: "https://evil.example/notion.so/" })).toEqual({});
    expect(projectPickup(blank, null)).toEqual({});
  });
});

describe("a CompanyCam project older than the opportunity is another job's (2026-12-17)", () => {
  it("is left off only when both dates are known and the project came first", () => {
    // Mahadwi: July's project, December's opportunity.
    expect(camOlderThanJob("2026-07-09T13:59:53.000Z", "2026-12-17T16:16:36.823Z")).toBe(true);
    // Made at the booking, after the opportunity: the job's own.
    expect(camOlderThanJob("2026-12-17T18:00:00.000Z", "2026-12-17T16:16:36.823Z")).toBe(false);
    expect(camOlderThanJob(null, "2026-12-17T16:16:36.823Z")).toBe(false);
    expect(camOlderThanJob("2026-07-09T13:59:53.000Z", null)).toBe(false);
    expect(camOlderThanJob("not a date", "2026-12-17T16:16:36.823Z")).toBe(false);
  });
});

describe("a quote won outside the app picks up its project too (2026-11-26)", () => {
  it("only when its opportunity is won and no other quote holds it", () => {
    expect(wonOutside(false, { status: "won" }, 1)).toBe(true);
    expect(wonOutside(false, { status: "open" }, 1)).toBe(false);
    expect(wonOutside(false, { status: "won" }, 2)).toBe(false);
    expect(wonOutside(false, null, 1)).toBe(false);
    // Accepted in the app goes the usual way.
    expect(wonOutside(true, { status: "won" }, 1)).toBe(false);
  });
});

describe("a won job's address follows its Notion project (2026-11-29)", () => {
  const won = (o: Partial<CustomerCopy> = {}) => copy({ projectNumber: "PP-900", ...o });

  it("takes Notion's street and city and says Confirmed", () => {
    expect(wonSiteRefresh(won(), { address: "9 New Crt", city: "Newtown" })).toEqual({ siteAddress: "9 New Crt", siteCity: "Newtown", addressStatus: "Confirmed" });
  });

  it("drops the line break Notion leaves after the street", () => {
    expect(wonSiteRefresh(won(), { address: "9 New Crt\n", city: "Newtown" }).siteAddress).toBe("9 New Crt");
  });

  it("only confirms when the address already matches, however it is written", () => {
    expect(wonSiteRefresh(won(), { address: " 1 old rd ", city: "OLDTOWN" })).toEqual({ addressStatus: "Confirmed" });
    expect(wonSiteRefresh(won({ addressStatus: "Confirmed" }), { address: "1 Old Rd", city: "Oldtown" })).toEqual({});
  });

  it("keeps the city when Notion has none", () => {
    expect(wonSiteRefresh(won(), { address: "9 New Crt", city: null })).toEqual({ siteAddress: "9 New Crt", addressStatus: "Confirmed" });
  });

  it("changes nothing when Notion has no street, or couldn't be read", () => {
    expect(wonSiteRefresh(won(), { address: "  ", city: "Newtown" })).toEqual({});
    expect(wonSiteRefresh(won(), null)).toEqual({});
  });

  it("leaves a quote that isn't won to GHL", () => {
    expect(wonSiteRefresh(copy(), { address: "9 New Crt", city: "Newtown" })).toEqual({});
  });
});

describe("the GHL contact follows a won job's Notion address (2026-11-29)", () => {
  const live = (o: Partial<{ address: string | null; city: string | null; postalCode: string | null }> = {}) => ({ address: "1 Old Rd", city: "Oldtown", postalCode: "A1A 1A1", ...o });

  it("sends Notion's street and city when the contact has another, and says what it had", () => {
    expect(wonContactFix("PP-900", live(), { address: "9 New Crt\n", city: "Newtown" })).toEqual({ line1: "9 New Crt", city: "Newtown", was: "1 Old Rd, Oldtown", postalCode: "A1A 1A1" });
  });

  it("sends nothing when they already agree, read loosely", () => {
    expect(wonContactFix("PP-900", live({ address: "9 new court", city: "NEWTOWN" }), { address: "9 New Crt", city: "Newtown" })).toBeNull();
    expect(wonContactFix("PP-900", live({ address: "9 New Crt" }), { address: "9 New Crt", city: null })).toBeNull();
  });

  it("sends when only the city or the unit differs", () => {
    expect(wonContactFix("PP-900", live({ address: "9 New Crt" }), { address: "9 New Crt", city: "Newtown" })?.city).toBe("Newtown");
    expect(wonContactFix("PP-900", live({ address: "9 New Crt", city: "Newtown" }), { address: "9 New Crt #2", city: "Newtown" })?.line1).toBe("9 New Crt #2");
  });

  it("fills a contact with no address", () => {
    expect(wonContactFix("PP-900", live({ address: null, city: null, postalCode: null }), { address: "9 New Crt", city: "Newtown" })).toEqual({ line1: "9 New Crt", city: "Newtown", was: null, postalCode: null });
  });

  it("sends nothing for a quote that isn't won, a blank Notion street, or a contact it couldn't read", () => {
    expect(wonContactFix(null, live(), { address: "9 New Crt", city: "Newtown" })).toBeNull();
    expect(wonContactFix("PP-900", live(), { address: " ", city: "Newtown" })).toBeNull();
    expect(wonContactFix("PP-900", live(), null)).toBeNull();
    expect(wonContactFix("PP-900", null, { address: "9 New Crt", city: "Newtown" })).toBeNull();
  });
});
