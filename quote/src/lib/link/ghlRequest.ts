import { ACCEPT_FIELDS, CONTACT_ORIGIN_FIELD, CONTACT_TIMING_FIELD, GHL_LOCATION_ID, LEAD_STAGE_IDS, LEADS_PIPELINE_ID, MEETING_SCHEDULED_STAGE_ID, OPP_FIELDS, PROJECT_WON_STAGE_NAME, SALES_PIPELINE_ID } from "@/lib/ghl/ids";
import type { GhlPipeline } from "@/lib/ghl/types";
import { normalizeEmail, normalizePhone } from "./identity";
import { replaceable } from "./origin";
import { stageToSet, TIMING_IN_GHL, type Timing } from "./lead";

/**
 * The one request the quote app sends to Make when a quote is created, so GHL gets the contact,
 * the opportunity, the quote number and the timing answer. Pure, no I/O: the app builds the
 * exact GHL request bodies here (tested), and Make only forwards them with its GHL connection.
 *
 * Three cases:
 * - "new-contact":     create the contact (never upsert: an upsert would silently merge into
 *                      and overwrite an existing contact), then the opportunity for it. The app
 *                      checks GHL for the same phone or email first.
 * - "new-opportunity": the contact exists; record the timing on it and create the opportunity.
 * - "link":            both exist; record the timing on the contact, put the quote number on
 *                      the opportunity, and move its stage only if it is still in the lead pipeline.
 *
 * In oppBody, the contact id of a contact Make has just created is written as CONTACT_ID_SLOT;
 * Make replaces it with the id GHL returned.
 */

export const CONTACT_ID_SLOT = "__CONTACT_ID__";

export type GhlMode = "new-contact" | "new-opportunity" | "link";

export type GhlRequest = {
  mode: GhlMode;
  contactId: string | null;
  opportunityId: string | null;
  /** JSON for POST /contacts/ (new-contact) or PUT /contacts/{id} (otherwise). */
  contactBody: string;
  /** JSON for POST /opportunities/ (new) or PUT /opportunities/{id} (link). */
  oppBody: string;
};

export type GhlRequestInput = {
  quoteNumber: string;
  /** The shared name, "Jane Doe - 1026 - Q-1234": becomes the opportunity's name. */
  opportunityName: string;
  timing: Timing;
  contactId: string | null;
  /** An existing opportunity to link, with the pipeline it is in now and its Source. */
  opportunity: { id: string; pipelineId: string | null; source?: string | null } | null;
  /** Only for a brand-new customer. */
  newContact: { firstName: string | null; lastName: string | null; phone: string | null; email: string | null; address: string | null; city: string | null } | null;
  /** Site address, if known, for the opportunity's Project Address / City. */
  site: { address: string | null; city: string | null };
  /**
   * Where they found us, when picked (2026-10-27), and what the existing contact and opportunity
   * already have. The pick replaces Quote Origin, the contact's Source and the opportunity's Source,
   * except where one already holds an exact option from the list (src/lib/link/origin.ts).
   */
  origin?: string | null;
  existing?: { origin: string | null; source: string | null } | null;
};

/** Drops empty values so GHL never receives a blank that overwrites something. */
function compact<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== "")) as Partial<T>;
}

const oppFields = (quoteNumber: string, site: GhlRequestInput["site"]) =>
  [
    { id: OPP_FIELDS.quoteNumber, field_value: quoteNumber },
    site.address ? { id: OPP_FIELDS.projectAddress, field_value: site.address } : null,
    site.city ? { id: OPP_FIELDS.projectCity, field_value: site.city } : null,
  ].filter((x) => x !== null);

export function buildGhlRequest(i: GhlRequestInput): GhlRequest {
  // The pick is the truth (2026-10-27): it replaces each field unless that field already holds an exact option.
  const fillOrigin = Boolean(i.origin) && replaceable(i.existing?.origin);
  const fillSource = Boolean(i.origin) && replaceable(i.existing?.source);
  const timingField = [
    { id: CONTACT_TIMING_FIELD, value: TIMING_IN_GHL[i.timing] },
    ...(fillOrigin ? [{ id: CONTACT_ORIGIN_FIELD, value: i.origin! }] : []),
  ];
  const sourceField = fillSource ? { source: i.origin! } : {};

  if (i.opportunity) {
    if (!i.contactId) throw new Error("An opportunity is always linked through its contact.");
    const stage = stageToSet(i.timing, { isNew: false, pipelineId: i.opportunity.pipelineId }, LEADS_PIPELINE_ID);
    return {
      mode: "link",
      contactId: i.contactId,
      opportunityId: i.opportunity.id,
      contactBody: JSON.stringify({ ...sourceField, customFields: timingField }),
      oppBody: JSON.stringify(
        compact({ pipelineStageId: stage ? LEAD_STAGE_IDS[stage] : null, source: i.origin && replaceable(i.opportunity.source) ? i.origin : null, customFields: oppFields(i.quoteNumber, i.site) }),
      ),
    };
  }

  const stage = stageToSet(i.timing, { isNew: true, pipelineId: null }, LEADS_PIPELINE_ID)!;
  const oppBody = JSON.stringify({
    locationId: GHL_LOCATION_ID,
    pipelineId: LEADS_PIPELINE_ID,
    pipelineStageId: LEAD_STAGE_IDS[stage],
    name: i.opportunityName,
    status: "open",
    contactId: i.contactId ?? CONTACT_ID_SLOT,
    // A new opportunity has no source yet, so a picked origin always goes on it (2026-10-27).
    ...(i.origin ? { source: i.origin } : {}),
    customFields: oppFields(i.quoteNumber, i.site),
  });

  if (i.contactId) {
    return { mode: "new-opportunity", contactId: i.contactId, opportunityId: null, contactBody: JSON.stringify({ ...sourceField, customFields: timingField }), oppBody };
  }

  const c = i.newContact;
  if (!c) throw new Error("A new customer needs their details.");
  return {
    mode: "new-contact",
    contactId: null,
    opportunityId: null,
    contactBody: JSON.stringify(
      // GHL matches and stores phones in E.164 (+14165550199), so that's how they're sent.
      compact({ locationId: GHL_LOCATION_ID, firstName: c.firstName, lastName: c.lastName, phone: normalizePhone(c.phone), email: normalizeEmail(c.email), address1: c.address, city: c.city, ...sourceField, customFields: timingField }),
    ),
    oppBody,
  };
}

/**
 * Linking a quote that says Needs linking to the job staff picked (2026-10-15). Same "link" route
 * through Make as starting a quote on an existing opportunity, with the contact left as it is (an
 * empty update). The job gets the quote number, the site if the quote's is confirmed, and the
 * CompanyCam link if the job has none; a job that was lost or abandoned is set back to open. Since 2026-11-18 the
 * quote's job folder goes on the job's Job Folder field the same way, when the job has none.
 */
export function buildLinkJob(i: {
  contactId: string;
  opportunityId: string;
  reopen: boolean;
  quoteNumber: string;
  site: { address: string | null; city: string | null } | null;
  companyCamUrl: string | null;
  folderUrl?: string | null;
}): GhlRequest {
  const fields = [
    ...oppFields(i.quoteNumber, i.site ?? { address: null, city: null }),
    ...(i.companyCamUrl ? [{ id: OPP_FIELDS.companyCamUrl, field_value: i.companyCamUrl }] : []),
    ...(i.folderUrl ? [{ id: OPP_FIELDS.jobFolder, field_value: i.folderUrl }] : []),
  ];
  return {
    mode: "link",
    contactId: i.contactId,
    opportunityId: i.opportunityId,
    contactBody: JSON.stringify({}),
    oppBody: JSON.stringify({ ...(i.reopen ? { status: "open" } : {}), customFields: fields }),
  };
}

/**
 * A new opportunity for a quote that says Needs linking (Albert, 2026-11-03: "create the opportunity
 * on the screen… same thing as in the preliminary"), for a customer whose listed opportunities are
 * other jobs (another unit at the same building). In the pipeline and stage staff picked (same day:
 * "an option to pick where and what pipeline and what stage"; checked by checkPlacement() in
 * linkJob.ts, never Won), named with the shared name, carrying the quote number, the site only if
 * confirmed, and the quote's CompanyCam link. Same "new-opportunity" route through Make; the contact is
 * left as it is (an empty update).
 */
export function buildNewJob(i: {
  contactId: string;
  quoteNumber: string;
  name: string;
  pipelineId: string;
  stageId: string;
  site: { address: string | null; city: string | null } | null;
  companyCamUrl: string | null;
  folderUrl?: string | null;
}): GhlRequest {
  return {
    mode: "new-opportunity",
    contactId: i.contactId,
    opportunityId: null,
    contactBody: JSON.stringify({}),
    oppBody: JSON.stringify({
      locationId: GHL_LOCATION_ID,
      pipelineId: i.pipelineId,
      pipelineStageId: i.stageId,
      name: i.name,
      status: "open",
      contactId: i.contactId,
      customFields: [
        ...oppFields(i.quoteNumber, i.site ?? { address: null, city: null }),
        ...(i.companyCamUrl ? [{ id: OPP_FIELDS.companyCamUrl, field_value: i.companyCamUrl }] : []),
        ...(i.folderUrl ? [{ id: OPP_FIELDS.jobFolder, field_value: i.folderUrl }] : []),
      ],
    }),
  };
}

/**
 * The booking step's one GHL write of its own: a job whose appointment was confirmed with no
 * opportunity gets one, in the Sales pipeline's Meeting (Scheduled) stage, already carrying the
 * quote number and the site. Same "new-opportunity" route through Make as a new quote; the
 * contact is left as it is (an empty update).
 */
export function buildBookingOpportunity(i: { contactId: string; quoteNumber: string; name: string; site: { address: string | null; city: string | null } }): GhlRequest {
  return {
    mode: "new-opportunity",
    contactId: i.contactId,
    opportunityId: null,
    contactBody: JSON.stringify({}),
    oppBody: JSON.stringify({
      locationId: GHL_LOCATION_ID,
      pipelineId: SALES_PIPELINE_ID,
      pipelineStageId: MEETING_SCHEDULED_STAGE_ID,
      name: i.name,
      status: "open",
      contactId: i.contactId,
      customFields: oppFields(i.quoteNumber, i.site),
    }),
  };
}

/**
 * Address arrived (Albert, 2026-10-27: "filled auto"): the site address read from the customer's own
 * messages goes onto their GHL contact, whose address was blank. The same "link" route through Make
 * as linking a job, so nothing changes in Make: the contact gets the street, and the city and postal
 * code only where the contact has none; the opportunity gets nothing new, only its own quote number
 * again, because the app writes a site onto an opportunity only once a person confirms it.
 */
export function buildContactAddress(i: {
  contactId: string;
  opportunityId: string;
  quoteNumber: string;
  address: { line1: string; city: string | null; postalCode: string | null };
  contact: { city: string | null; postalCode?: string | null };
}): GhlRequest {
  return {
    mode: "link",
    contactId: i.contactId,
    opportunityId: i.opportunityId,
    contactBody: JSON.stringify(
      compact({ address1: i.address.line1, city: i.contact.city ? null : i.address.city, postalCode: i.contact.postalCode ? null : i.address.postalCode }),
    ),
    oppBody: JSON.stringify({ customFields: oppFields(i.quoteNumber, { address: null, city: null }) }),
  };
}

/**
 * A won job's Notion address onto its GHL contact (Albert, 2026-11-29: "build the contact address sync too"). Unlike
 * Address arrived, this replaces the street and the city: Notion owns a won job's site. The postal code is left as it
 * is (Notion has none). The opportunity gets only its quote number, as with Address arrived: its Project Address is
 * never changed here. Same "link" route through Make, so Make needs no change.
 */
export function buildWonContactAddress(i: { contactId: string; opportunityId: string; quoteNumber: string; address: { line1: string; city: string | null } }): GhlRequest {
  return buildContactStreet(i);
}

/**
 * A street and city onto a GHL contact, replacing what it holds, through Make's link route: a won job's Notion address
 * (above), and a repeat customer's new site typed on New quote (2026-12-17, ./repeatSite.ts). The opportunity gets only
 * its quote number again; its Project Address is never changed here.
 */
export function buildContactStreet(i: { contactId: string; opportunityId: string; quoteNumber: string; address: { line1: string; city: string | null } }): GhlRequest {
  return {
    mode: "link",
    contactId: i.contactId,
    opportunityId: i.opportunityId,
    contactBody: JSON.stringify(compact({ address1: i.address.line1, city: i.address.city })),
    oppBody: JSON.stringify({ customFields: oppFields(i.quoteNumber, { address: null, city: null }) }),
  };
}

/* ---------- acceptance (Albert, 2026-10-27) ---------- */

/** The Sales pipeline's "2. *Project Won* " stage, found by name in GHL's pipeline list; null when it isn't there. */
export function wonStageId(list: GhlPipeline[]): string | null {
  const sales = list.find((p) => p.id === SALES_PIPELINE_ID);
  const won = sales?.stages.filter((s) => PROJECT_WON_STAGE_NAME.test(s.name)) ?? [];
  return won.length === 1 ? won[0].id : null;
}

const acceptedQuoteField = (link: string | null) => (ACCEPT_FIELDS.acceptedQuote && link ? [{ id: ACCEPT_FIELDS.acceptedQuote, field_value: link }] : []);

/**
 * Accepting a quote moves its opportunity to won: the value is the accepted total WITH HST (Albert:
 * Notion's Value Approx and the balance owing are tracked against it), the accepted quote's link goes
 * on it first, and the stage and the status change in the same request, because GHL's "Project Won"
 * workflow (and so Make 3710214, the Notion project and the WhatsApp post) fires on either. Same
 * "link" route through Make as linking a job, with the contact left as it is, so Make needs no new
 * route for this.
 */
export function buildWon(i: { contactId: string; opportunityId: string; wonStageId: string; total: number; acceptedLink: string | null }): GhlRequest {
  return {
    mode: "link",
    contactId: i.contactId,
    opportunityId: i.opportunityId,
    contactBody: JSON.stringify({}),
    oppBody: JSON.stringify({
      pipelineId: SALES_PIPELINE_ID,
      pipelineStageId: i.wonStageId,
      status: "won",
      monetaryValue: i.total,
      ...(acceptedQuoteField(i.acceptedLink).length ? { customFields: acceptedQuoteField(i.acceptedLink) } : {}),
    }),
  };
}

/**
 * A change after acceptance (2026-10-27): the opportunity's value follows the new contract total,
 * with HST, and the accepted-quote link points at the change. Stage and status are left alone, so
 * GHL's won workflow does not fire again.
 */
export function buildContract(i: { contactId: string; opportunityId: string; total: number; link: string | null }): GhlRequest {
  return {
    mode: "link",
    contactId: i.contactId,
    opportunityId: i.opportunityId,
    contactBody: JSON.stringify({}),
    oppBody: JSON.stringify({ monetaryValue: i.total, ...(acceptedQuoteField(i.link).length ? { customFields: acceptedQuoteField(i.link) } : {}) }),
  };
}

/**
 * A quote sent, or marked sent, before any acceptance (Albert, 2026-11-17: "push the value to GHL on first send too.
 * essentially it is always live data from the quote app"): the opportunity's value is what went out, with HST. Value
 * only: stage, status and the accepted-quote link are left alone.
 */
export function buildValue(i: { contactId: string; opportunityId: string; total: number }): GhlRequest {
  return { mode: "link", contactId: i.contactId, opportunityId: i.opportunityId, contactBody: JSON.stringify({}), oppBody: JSON.stringify({ monetaryValue: i.total }) };
}

/** Cancelling an acceptance (staff, with a reason): the opportunity is lost. The Notion project is left to a person. */
export function buildLost(i: { contactId: string; opportunityId: string }): GhlRequest {
  return { mode: "link", contactId: i.contactId, opportunityId: i.opportunityId, contactBody: JSON.stringify({}), oppBody: JSON.stringify({ status: "lost" }) };
}

/* ---------- the Follow up page (Albert, 2026-11-07) ---------- */

/** The Sales pipeline's "1b. Postponed " stage (trailing space and all), found by name like the won stage; null when it isn't there once. */
export function postponedStageId(list: GhlPipeline[]): string | null {
  const sales = list.find((p) => p.id === SALES_PIPELINE_ID);
  const found = sales?.stages.filter((s) => /postponed/i.test(s.name)) ?? [];
  return found.length === 1 ? found[0].id : null;
}

/**
 * Postpone until a date: the opportunity to the Sales pipeline's Postponed stage, still open, with its Postponed Until
 * date field (made by Albert in GHL, 2026-11-07) when the app knows the field. Same "link" route as linking a job; the
 * contact is left as it is.
 */
export function buildPostpone(i: { contactId: string; opportunityId: string; stageId: string; untilFieldId: string | null; until: string }): GhlRequest {
  return {
    mode: "link",
    contactId: i.contactId,
    opportunityId: i.opportunityId,
    contactBody: JSON.stringify({}),
    oppBody: JSON.stringify({
      pipelineId: SALES_PIPELINE_ID,
      pipelineStageId: i.stageId,
      status: "open",
      ...(i.untilFieldId ? { customFields: [{ id: i.untilFieldId, field_value: i.until }] } : {}),
    }),
  };
}

/**
 * Lost, with GHL's own lost reason: GHL takes the reason only on PUT /opportunities/{id}/status (its docs), so this goes
 * through Make's "status" route, whose filter takes exactly this shape.
 */
export function lostStatusBody(lostReasonId: string | null): string {
  return JSON.stringify(lostReasonId ? { status: "lost", lostReasonId } : { status: "lost" });
}

/** Lost Details (2026-11-07): the reason, the note, when and who, on the opportunity's own text field, on the "link" route. */
export function buildLostDetails(i: { contactId: string; opportunityId: string; fieldId: string; text: string }): GhlRequest {
  return { mode: "link", contactId: i.contactId, opportunityId: i.opportunityId, contactBody: JSON.stringify({}), oppBody: JSON.stringify({ customFields: [{ id: i.fieldId, field_value: i.text }] }) };
}

/** The words Lost Details holds: "Price - Too High · Went with someone cheaper · 2026-11-07 · Joey". */
export const lostDetailsText = (i: { reason: string; note?: string | null; day: string; by: string }) => [i.reason, i.note?.trim() || null, i.day, i.by].filter(Boolean).join(" · ").slice(0, 2000);
