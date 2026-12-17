import { displayPhone, normalizeEmail, normalizePhone } from "./identity";
import { buildingType, type BuildingType } from "@/lib/quick/plan";
import { isTiming, type Timing } from "./lead";
import { isOrigin, type Origin } from "./origin";
import { cleanDescription } from "@/lib/quotes/group";
import { SITE_CHOICES, type SiteChoice } from "./repeatSite";

/**
 * What the New quote screen sends, checked before anything is written. Pure, no I/O.
 *
 * Two ways in (Albert, 2026-10-13/14):
 * - an existing GHL contact, with one of their opportunities or a new one;
 * - a brand-new customer (the one time the app takes customer details), with a new opportunity.
 * Every quote asks when they plan to do the project. Two kinds (Albert, 2026-10-18): a
 * preliminary (the quick form, Basis "Preliminary") and a full quote (Basis "Measured", opened
 * straight in the editor). The request says `kind: "measured"` for the second; anything else is a
 * preliminary, as every quote was before.
 */

export type Basis = "Preliminary" | "Measured";
/** Which New quote screen: the quick form (preliminary) or the full quote. */
export type NewQuoteKind = "preliminary" | "full";

export type NewCustomer = {
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
};

export type NewQuoteRequest = {
  contactId: string | null;
  /** An existing opportunity's id, or null for "create a new opportunity". */
  opportunityId: string | null;
  timing: Timing;
  /** Staff confirmed the contact's address is the site for this quote. */
  addressConfirmed: boolean;
  newCustomer: NewCustomer | null;
  /** Staff saw the GHL matches for this phone or email and confirmed it's a different person. */
  forceNew: boolean;
  /** Version 1's basis, picked on the screen (2026-11-07; Preliminary unless changed), whichever screen made it. */
  basis: Basis;
  /** Where they found us (2026-10-27), or null when not picked; anything off the list reads as not picked. */
  origin: Origin | null;
  /** The quote's description (2026-11-03): staff's short label for All quotes, e.g. "Unit 1204 · kitchen + hall"; null when blank. */
  description: string | null;
  /** Building Type (2026-12-01), required: one of BUILDINGS. */
  building: BuildingType;
  /**
   * A repeat customer's site (2026-12-17, ./repeatSite.ts), existing contacts only: "same" takes the contact's address
   * (as every quote did before), "new" the site typed in `newSite`, "unknown" none for now.
   */
  site: SiteChoice;
  newSite: { address: string; city: string | null } | null;
};

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

const GHL_ID = /^[A-Za-z0-9]{6,40}$/;

function text(v: unknown, max = 200): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t === "" ? null : t.slice(0, max);
}

export function parseNewQuote(raw: unknown): Parsed<NewQuoteRequest> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (!isTiming(r.timing)) return { ok: false, message: "Choose when they're planning to do the project." };
  // Required (Albert, 2026-12-01: "yes required"): the first-day text's arrival time follows it.
  const building = buildingType(r.building);
  if (!building) return { ok: false, message: "Pick the building type: House, Townhouse, Condo / Apartment or Commercial." };

  const contactId = text(r.contactId, 40);
  const opportunityId = text(r.opportunityId, 40);
  if (contactId && !GHL_ID.test(contactId)) return { ok: false, message: "That GHL contact id isn't valid." };
  if (opportunityId && !GHL_ID.test(opportunityId)) return { ok: false, message: "That GHL opportunity id isn't valid." };

  // The basis is picked on both screens (Albert, 2026-11-07: "there should always be an option to pick if the quote being
  // sent out will be a preliminary; or measured… The default should be a preliminary if it is a completely new quote").
  // `basis` wins; a request without one keeps the old reading of `kind`.
  const basis: Basis = r.basis === "Measured" || r.basis === "Preliminary" ? r.basis : r.kind === "measured" ? "Measured" : "Preliminary";
  const origin = isOrigin(r.origin) ? r.origin : null;
  const description = cleanDescription(r.description);
  if (contactId) {
    const site: SiteChoice = (SITE_CHOICES as readonly unknown[]).includes(r.site) ? (r.site as SiteChoice) : "same";
    const ns = (r.newSite && typeof r.newSite === "object" ? r.newSite : {}) as Record<string, unknown>;
    const newAddress = site === "new" ? text(ns.address) : null;
    if (site === "new" && !newAddress) return { ok: false, message: "Type the new site's street address, or pick Not known yet." };
    const newSite = newAddress ? { address: newAddress, city: text(ns.city, 80) } : null;
    // Nothing to confirm when there's no address yet.
    const addressConfirmed = site !== "unknown" && r.addressConfirmed === true;
    return { ok: true, value: { contactId, opportunityId, timing: r.timing, addressConfirmed, newCustomer: null, forceNew: false, basis, origin, description, building, site, newSite } };
  }
  if (opportunityId) return { ok: false, message: "Pick the customer before their opportunity." };

  const n = (r.newCustomer && typeof r.newCustomer === "object" ? r.newCustomer : {}) as Record<string, unknown>;
  const firstName = text(n.firstName, 80);
  const lastName = text(n.lastName, 80);
  const phoneRaw = text(n.phone, 40);
  const emailRaw = text(n.email, 120);
  if (!firstName && !lastName) return { ok: false, message: "Type the new customer's name." };
  if (!phoneRaw && !emailRaw) return { ok: false, message: "Add a phone number or an email, so GHL can reach them." };
  if (phoneRaw && !normalizePhone(phoneRaw)) return { ok: false, message: "That phone number doesn't look right. Use 10 digits, e.g. 416-555-0123." };
  if (emailRaw && !normalizeEmail(emailRaw)) return { ok: false, message: "That email doesn't look right." };
  const address = text(n.address);
  const city = text(n.city, 80);
  return {
    ok: true,
    value: {
      contactId: null,
      opportunityId: null,
      timing: r.timing,
      // Typed for this quote by the person creating it, so it's confirmed when present.
      addressConfirmed: Boolean(address),
      newCustomer: { firstName, lastName, phone: phoneRaw ? displayPhone(phoneRaw) : null, email: normalizeEmail(emailRaw), address, city },
      forceNew: r.forceNew === true,
      basis,
      origin,
      description,
      building,
      site: "same",
      newSite: null,
    },
  };
}
