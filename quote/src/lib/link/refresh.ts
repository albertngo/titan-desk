import { sameStreet } from "./booking";
import { displayPhone, normalizeEmail, normalizePhone } from "./identity";

/**
 * Keeping a quote's customer copy in step with GHL (Albert, 2026-10-14). Pure, no I/O: the
 * quote page reads GHL when it opens and this decides what, if anything, changes on the copy.
 *
 * - Name, phone and email follow the GHL contact.
 * - An unconfirmed address is only the contact's address, so it follows the contact.
 * - A confirmed address is the site: it follows the opportunity's Project Address.
 * - Once won (a PP number), the address belongs to the Notion project and is left alone.
 * - Nothing is ever blanked: an empty value in GHL keeps what the quote has.
 * - A contact address that is another of the customer's quotes' site is not copied (`contactTaken`, 2026-12-17,
 *   `takenByAnother()` in ./repeatSite.ts): the contact has moved on to that job.
 */

export type CustomerCopy = {
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  siteAddress: string | null;
  siteCity: string | null;
  addressStatus: string | null;
  projectNumber: string | null;
};

export type LiveContact = { firstName: string | null; lastName: string | null; phone: string | null; email: string | null; address: string | null; city: string | null };
export type LiveSite = { address: string | null; city: string | null };

export type CustomerPatch = Partial<Pick<CustomerCopy, "firstName" | "lastName" | "phone" | "email" | "siteAddress" | "siteCity" | "addressStatus">>;

const t = (v: string | null | undefined) => v?.trim().replace(/\s+/g, " ") || null;
const differs = (a: string | null, b: string | null) => (a ?? "").toLowerCase() !== (b ?? "").toLowerCase();

export function customerRefresh(copy: CustomerCopy, contact: LiveContact | null, site: LiveSite | null, contactTaken = false): CustomerPatch {
  const patch: CustomerPatch = {};
  if (contact) {
    const first = t(contact.firstName);
    const last = t(contact.lastName);
    if (first && first !== copy.firstName) patch.firstName = first;
    if (last && last !== copy.lastName) patch.lastName = last;
    const phone = normalizePhone(contact.phone);
    if (phone && phone !== normalizePhone(copy.phone)) patch.phone = displayPhone(phone);
    const email = normalizeEmail(contact.email);
    if (email && email !== normalizeEmail(copy.email)) patch.email = email;
  }

  if (t(copy.projectNumber)) return patch;
  const confirmed = copy.addressStatus === "Confirmed";
  if (!confirmed && contactTaken) return patch;
  const from = confirmed ? site : contact;
  const address = t(from?.address);
  if (!address) return patch;
  const city = t(from?.city);
  if (differs(address, t(copy.siteAddress)) || (city && differs(city, t(copy.siteCity)))) {
    patch.siteAddress = address;
    if (city) patch.siteCity = city;
    if (!confirmed && copy.addressStatus !== "Unconfirmed") patch.addressStatus = "Unconfirmed";
  }
  return patch;
}

/**
 * A won job's site follows its Notion project (Albert, 2026-11-29: "do both", after a quote kept an old address marked
 * Unconfirmed once won, with no way to put it right). Notion owns a won job's address, so its Street Address and City
 * are copied onto the quote, and the quote says Confirmed: it is the project's own site. Pure, no I/O; the quote page
 * reads the Notion project when it opens. A blank Street Address in Notion changes nothing (nothing is ever blanked),
 * and a quote that isn't won is left to `customerRefresh()`.
 */
export function wonSiteRefresh(copy: Pick<CustomerCopy, "siteAddress" | "siteCity" | "addressStatus" | "projectNumber">, site: LiveSite | null): CustomerPatch {
  if (!t(copy.projectNumber)) return {};
  const address = t(site?.address);
  if (!address) return {};
  const city = t(site?.city);
  const patch: CustomerPatch = {};
  if (differs(address, t(copy.siteAddress)) || (city && differs(city, t(copy.siteCity)))) {
    patch.siteAddress = address;
    if (city) patch.siteCity = city;
  }
  if (copy.addressStatus !== "Confirmed") patch.addressStatus = "Confirmed";
  return patch;
}

/** What goes onto the GHL contact for a won job (`wonContactFix()`), and what it had before, for the quote's note. */
export type ContactFix = { line1: string; city: string | null; was: string | null; postalCode: string | null };

/**
 * The GHL contact follows a won job's Notion project too (Albert, 2026-11-29: "build the contact address sync too"):
 * the contact's address is where the next appointment is and what the booking texts read. Pure, no I/O. Returns the
 * street and city to send when the Notion street isn't the contact's (read loosely, `sameStreet()`: case, punctuation
 * and Crt/Court don't matter; a unit does) or the city differs. Null when the quote isn't won, Notion has no street,
 * the contact couldn't be read, or they already agree. The postal code is never sent (Notion has none); it is
 * returned so the note can say it was kept.
 */
export function wonContactFix(
  projectNumber: string | null,
  contact: { address: string | null; city: string | null; postalCode?: string | null } | null,
  site: LiveSite | null,
): ContactFix | null {
  if (!t(projectNumber) || !contact) return null;
  const line1 = t(site?.address);
  if (!line1) return null;
  const city = t(site?.city);
  if (sameStreet(contact.address, line1) && (!city || !differs(city, t(contact.city)))) return null;
  return { line1, city, was: [t(contact.address), t(contact.city)].filter(Boolean).join(", ") || null, postalCode: t(contact.postalCode) };
}

/**
 * The PP number and Notion page of an accepted quote's project (2026-10-27). Make 3710214 makes the
 * Notion project when the opportunity goes to Project Won and writes both back onto the opportunity;
 * the quote copies them the next time it opens. Blanks are filled, never overwritten: a PP number is
 * the project's identity, and a different one on the opportunity is for a person to look at. Only a
 * number that looks like one ("PP-412") and an https link are taken. Notion's page links are
 * notion.so, notion.site or, since 2026, app.notion.com ("https://app.notion.com/p/…").
 *
 * The job's CompanyCam link comes along too (2026-10-27): a quote started in the app, never booked,
 * has none of its own even when the opportunity has one from an earlier booking.
 */
export type ProjectPatch = { projectNumber?: string; notionProjectUrl?: string; companyCamUrl?: string };

const NOTION_PAGE = /^https:\/\/((www|app)\.)?notion\.(so|site|com)\//;
const COMPANYCAM = /^https:\/\/app\.companycam\.com\//;

/**
 * A quote won outside the app (Albert, 2026-11-26: "can we link PP 536 to MARIO in notion. its currently not linked"):
 * staff won it in GHL or the store and Make made its Notion project, so the app never saw an acceptance. Its PP number
 * and Notion page are taken all the same, but only when its opportunity is marked won and no other quote holds that
 * opportunity, so a PP number never lands on a quote that isn't that project's.
 */
export function wonOutside(accepted: boolean, live: { status?: string | null } | null, quotesOnOpportunity: number): boolean {
  return !accepted && live?.status === "won" && quotesOnOpportunity === 1;
}

/**
 * A CompanyCam project made before the job's opportunity belongs to an earlier job (Albert, 2026-12-17: "ignore ccam
 * project thats older than the opp"). Mahadwi's new opportunity got July's project link from GHL, copied off the
 * contact, and the quote took it. True only when both dates are known and the project is the older one.
 */
export function camOlderThanJob(projectCreatedAt: string | null | undefined, opportunityCreatedAt: string | null | undefined): boolean {
  const cam = projectCreatedAt ? Date.parse(projectCreatedAt) : NaN;
  const opp = opportunityCreatedAt ? Date.parse(opportunityCreatedAt) : NaN;
  return Number.isFinite(cam) && Number.isFinite(opp) && cam < opp;
}

export function projectPickup(
  copy: { projectNumber: string | null; notionProjectUrl: string | null; companyCamUrl?: string | null },
  live: { projectNumber: string | null; notionUrl: string | null; companyCamUrl?: string | null } | null,
): ProjectPatch {
  if (!live) return {};
  const patch: ProjectPatch = {};
  const pp = t(live.projectNumber)?.toUpperCase().replace(/^PP\s*-?\s*/, "PP-") ?? null;
  if (!t(copy.projectNumber) && pp && /^PP-\d{1,6}$/.test(pp)) patch.projectNumber = pp;
  const url = t(live.notionUrl);
  if (!t(copy.notionProjectUrl) && url && NOTION_PAGE.test(url)) patch.notionProjectUrl = url;
  const cam = t(live.companyCamUrl);
  if (!t(copy.companyCamUrl) && cam && COMPANYCAM.test(cam)) patch.companyCamUrl = cam;
  return patch;
}

