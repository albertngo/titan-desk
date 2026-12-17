import "server-only";
import { requireQuoter, requireQuoterPerson } from "@/lib/auth";
import { AirtableError, createRecord, getRecord, listRecords, updateRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { getContact, ghlConfigured, GhlError, GhlNotConfigured, opportunitiesForContact, pipelines, searchContacts, type GhlContact } from "@/lib/ghl/client";
import { displayPhone, normalizePhone, quoteNumber, sameCustomer } from "@/lib/link/identity";
import { addressStatus } from "@/lib/link/lead";
import { buildContactStreet, buildGhlRequest } from "@/lib/link/ghlRequest";
import { sameSiteQuotes, type SiblingQuote } from "@/lib/link/repeatSite";
import { parseNewQuote, type NewQuoteRequest } from "@/lib/link/newQuote";
import { makeConfigured, sendToGhl } from "@/lib/make/client";
import type { CustomerSearch, FoundCustomer, StartResult } from "./types";
import { buildPreliminary, distinctNames, parseWorks, splitScopes, type QuickWork } from "@/lib/quick/plan";
import { profileUses, profileWording } from "@/lib/quick/stairs";
import { getQuickForm, getQuickProfiles, getRateCard, quickProducts } from "./load";
import { buildCatalogue, type CardEntry, type EditorLine } from "@/lib/editor/model";
import { feeFor, stairBaseLine } from "./fees";
import { firstVersion, quotesByOpportunity } from "./records";
import { fillVersion } from "./save";
import { after } from "next/server";
import { syncPosCustomers } from "./pos";
import { num, str } from "./values";

export type { CustomerSearch, StartResult };

/**
 * Starting a quote: find the customer in GHL, then create the quote (Quotes row) and its
 * version 1 (Quote Versions row). Every export checks the caller is a quoter first.
 *
 * GHL is only read here. A new contact or opportunity is created by Make, never by this app;
 * until that step is switched on, a quote started that way is saved as "Needs linking".
 */

/** What the New quote screen needs to know about this deployment. */
export async function newQuoteSettings() {
  await requireQuoter();
  return { ghlWrites: makeConfigured() };
}

/** Each contact with their opportunities, labelled, and any quote already made for each. */
async function withOpportunities(contacts: GhlContact[]): Promise<FoundCustomer[]> {
  const [opps, pipes, existing, theirs] = await Promise.all([
    Promise.all(contacts.map((c) => opportunitiesForContact(c.id))),
    pipelines().catch(() => []),
    quotesByOpportunity(),
    quotesOfContacts(contacts.map((c) => c.id)).catch(() => new Map<string, SiblingQuote[]>()),
  ]);
  const stageName = new Map(pipes.flatMap((p) => p.stages.map((s) => [s.id, s.name] as const)));
  const pipeName = new Map(pipes.map((p) => [p.id, p.name] as const));
  return contacts.map((contact, i) => ({
    contact,
    // A repeat customer (2026-12-17): the contact's address is already one of their quotes' site.
    sameSite: sameSiteQuotes(contact.address, theirs.get(contact.id) ?? []).map((q) => ({ quoteNumber: q.quoteNumber, versionId: q.versionId, won: q.won })),
    opportunities: opps[i]
      .map((o) => ({
        id: o.id,
        name: o.name,
        status: o.status,
        pipeline: o.pipelineId ? (pipeName.get(o.pipelineId) ?? null) : null,
        stage: o.stageId ? (stageName.get(o.stageId) ?? null) : null,
        updatedAt: o.updatedAt,
        existing: existing.has(o.id) ? { quoteNumber: existing.get(o.id)!.quoteNumber, versionId: existing.get(o.id)!.versionId } : null,
      }))
      // Open work first, then most recently touched.
      .sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")),
  }));
}

/** The quotes on these GHL contacts, with their sites, keyed by contact (2026-12-17). */
async function quotesOfContacts(contactIds: string[]): Promise<Map<string, SiblingQuote[]>> {
  const ids = contactIds.filter((c) => /^[A-Za-z0-9]{6,40}$/.test(c));
  const out = new Map<string, SiblingQuote[]>();
  if (ids.length === 0) return out;
  const rows = await listRecords(T.quotes, {
    fields: [QUOTE.ghlContactId, QUOTE.quoteNumber, QUOTE.versions, QUOTE.siteAddress, QUOTE.projectNumber],
    filterByFormula: `OR(${ids.map((c) => `{${QUOTE.ghlContactId}}='${c}'`).join(",")})`,
  });
  for (const r of rows) {
    const contact = str(r.fields[QUOTE.ghlContactId]);
    if (!contact) continue;
    const versions = r.fields[QUOTE.versions];
    const q: SiblingQuote = {
      id: r.id,
      quoteNumber: str(r.fields[QUOTE.quoteNumber]),
      versionId: Array.isArray(versions) ? ((versions as string[]).at(-1) ?? null) : null,
      siteAddress: str(r.fields[QUOTE.siteAddress]),
      won: Boolean(str(r.fields[QUOTE.projectNumber])),
      createdTime: r.createdTime,
    };
    out.set(contact, [...(out.get(contact) ?? []), q]);
  }
  return out;
}

export async function findCustomers(query: string): Promise<CustomerSearch> {
  await requireQuoter();
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return { ok: true, customers: [] };
  try {
    return { ok: true, customers: await withOpportunities(await searchContacts(q)) };
  } catch (e) {
    if (e instanceof GhlNotConfigured) return { ok: false, reason: "not-configured", message: e.message };
    console.error("findCustomers", e);
    return { ok: false, reason: "error", message: "GHL didn't answer. Try again in a moment, or add them as a new customer." };
  }
}

/** GHL contacts with the same phone or email as a customer about to be added as new. */
async function alreadyInGhl(typed: { phone: string | null; email: string | null }): Promise<GhlContact[]> {
  const queries = [typed.email, normalizePhone(typed.phone)?.slice(-10)].filter((q): q is string => Boolean(q));
  const found = (await Promise.all(queries.map((q) => searchContacts(q, 10)))).flat();
  const unique = new Map(found.filter((c) => sameCustomer(c, typed)).map((c) => [c.id, c]));
  return [...unique.values()];
}


export async function startQuote(raw: unknown): Promise<StartResult> {
  const person = await requireQuoterPerson();
  const email = person.email;
  const parsed = parseNewQuote(raw);
  if (!parsed.ok) return parsed;
  const req = parsed.value;
  // The quick form's work, one per option (2026-10-31): which choices and how much, never a price (src/lib/quick/plan.ts).
  const works = parseWorks(raw);
  // Building and the project description are the quote's, the same on every option: the first one's.
  const work = works[0] ?? null;

  try {
    // One opportunity, one quote: an existing quote is opened, never duplicated.
    if (req.opportunityId) {
      const hit = (await quotesByOpportunity()).get(req.opportunityId);
      if (hit) {
        const versionId = hit.versionId ?? (await firstVersion(hit.quoteId, hit.quoteNumber ?? "Q-?", req.basis, person));
        return { ok: true, versionId, reused: true, filled: false };
      }
    }

    let linkedOpp: { id: string; pipelineId: string | null; source?: string | null } | null = null;
    let who: { first: string | null; last: string | null; phone: string | null; email: string | null; address: string | null; city: string | null };
    let existing: { origin: string | null; source: string | null } | null = null;
    if (req.contactId) {
      const contact = await getContact(req.contactId);
      if (!contact) return { ok: false, message: "That contact isn't in GHL any more. Search again." };
      // Read fresh from GHL: a field that already holds an exact option is kept (2026-10-27).
      existing = { origin: contact.origin ?? null, source: contact.source ?? null };
      if (req.opportunityId) {
        const theirs = (await opportunitiesForContact(req.contactId)).find((o) => o.id === req.opportunityId);
        if (!theirs) return { ok: false, message: "That opportunity belongs to a different contact. Search again." };
        linkedOpp = { id: theirs.id, pipelineId: theirs.pipelineId, source: theirs.source ?? null };
      }
      who = { first: contact.firstName, last: contact.lastName, phone: displayPhone(contact.phone), email: contact.email, address: contact.address, city: contact.city };
      // A repeat customer's site (2026-12-17): a new site typed on New quote, or none yet; "same" keeps the contact's.
      if (req.site === "new" && req.newSite) who = { ...who, address: req.newSite.address, city: req.newSite.city ?? contact.city };
      else if (req.site === "unknown") who = { ...who, address: null, city: null };
    } else {
      const n = req.newCustomer!;
      // "New" customers are checked against GHL first, so nobody is added twice by accident.
      if (!req.forceNew && ghlConfigured()) {
        const matches = await alreadyInGhl({ phone: n.phone, email: n.email });
        if (matches.length > 0) {
          return {
            ok: false,
            message: `${matches.length === 1 ? "This customer is" : "These customers are"} already in GHL with that ${
              matches.some((m) => sameCustomer(m, { phone: n.phone, email: null })) ? "phone number" : "email"
            }. Pick them below, or confirm it's a different person.`,
            duplicates: await withOpportunities(matches),
          };
        }
      }
      who = { first: n.firstName, last: n.lastName, phone: n.phone, email: n.email, address: n.address, city: n.city };
    }

    const linked = Boolean(req.contactId && req.opportunityId);
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    const note = [
      linked ? null : `${today}: started in the quote app by ${email}. Needs ${req.contactId ? "a new GHL opportunity" : "a new GHL contact and opportunity"}; link it once it exists.`,
      `Building: ${req.building}.`,
      work?.description ? `Description of project (internal): ${work.description}` : null,
    ]
      .filter(Boolean)
      .join("\n") || null;

    const quote = await createRecord(T.quotes, {
      [QUOTE.firstName]: who.first,
      [QUOTE.lastName]: who.last,
      [QUOTE.customerName]: [who.first, who.last].filter(Boolean).join(" ") || null,
      // The quote's description (2026-11-03), when one was typed: a staff-only label for All quotes.
      ...(req.description ? { [QUOTE.description]: req.description } : {}),
      // Building Type (2026-12-01), required on the screen; the Notes line above stays for a person reading Notes.
      [QUOTE.buildingType]: req.building,
      [QUOTE.phone]: who.phone,
      [QUOTE.email]: who.email,
      [QUOTE.siteAddress]: who.address,
      [QUOTE.siteCity]: who.city,
      [QUOTE.addressStatus]: addressStatus(who.address, req.addressConfirmed),
      [QUOTE.linkStatus]: linked ? "Linked" : "Needs linking",
      [QUOTE.projectTiming]: req.timing,
      [QUOTE.ghlContactId]: req.contactId,
      [QUOTE.ghlOpportunityId]: req.opportunityId,
      [QUOTE.pipeline]: "Project",
      [QUOTE.notes]: note,
    });
    const quoteNo = str(quote.fields[QUOTE.quoteNumber]) ?? quoteNumber(num(quote.fields[QUOTE.seq]) ?? 0);
    const versionId = await firstVersion(quote.id, quoteNo, req.basis, person);
    const oppId = await pushToGhl(quote.id, quoteNo, str(quote.fields[QUOTE.displayName]) ?? quoteNo, req, who, linkedOpp, today, existing);
    if (req.site === "new" && req.newSite && req.contactId) await newSiteOnContact(quote.id, req.contactId, oppId, quoteNo, req.newSite, today);
    else if (req.site === "unknown") await noteOnQuote(quote.id, `${today}: the contact's address is another quote's site, so this one starts with no address. Put the new site on the GHL contact when you have it.`);
    // The quick form's work goes in whatever the basis (2026-11-07: the basis is picked apart from the screen); a full quote opens empty.
    // Every new quote's customer goes into Lightspeed and Hike (Albert, 2026-12-07), after the answer: Hike's check reads
    // its whole customer list, which would hold up the start. Never fails the start.
    after(() => syncPosCustomers(quote.id, { created: true }));
    const filled = works.length > 0 ? await fillFromQuickForm(quote.id, versionId, works, today, req.basis === "Measured") : false;
    return { ok: true, versionId, reused: false, filled };
  } catch (e) {
    console.error("startQuote", e);
    if (e instanceof AirtableError && (e.status === 401 || e.status === 403)) {
      return { ok: false, message: "Airtable refused the save. The app's Airtable token needs permission to write records (data.records:write)." };
    }
    if (e instanceof GhlNotConfigured) return { ok: false, message: e.message };
    if (e instanceof GhlError) return { ok: false, message: "GHL didn't answer. Try again in a moment." };
    return { ok: false, message: "The quote couldn't be created. Try again; if it keeps failing, tell Albert." };
  }
}

/**
 * Price the quick form's rows from Airtable and write them into version 1, one option per tab
 * (2026-10-31), each with its staircases' customer-facing description (2026-10-18). Never fails
 * the quote: whatever couldn't be priced, or a failed save, is noted on the quote and the editor
 * opens instead.
 */
async function fillFromQuickForm(quoteId: string, versionId: string, works: QuickWork[], today: string, measured = false): Promise<boolean> {
  try {
    const built = await buildQuickOptions(works);
    const problems = built.flatMap((b, i) => (b.skipped.length ? [`${built.length > 1 ? `option ${i + 1}: ` : ""}${b.skipped.join("; ")}`] : []));
    // No glue is picked for anyone (2026-11-06): one missing goes in at labour only, is flagged in the editor and stops a send.
    for (const [i, b] of built.entries()) if (b.needsGlue.length) problems.push(`${built.length > 1 ? `option ${i + 1}: ` : ""}pick the glue in the editor (${b.needsGlue.join(", ")})`);
    const options = built.filter((b) => b.lines.length > 0);
    let filled = false;
    // A stairs option starts with Delivery in its Private section (2026-11-06/07, never shown); a flooring option gets
    // its Delivery line only when version 1 is Measured (picked on the screen, 2026-11-07), never on a preliminary.
    const card = options.some((o) => o.scope === "Stairs") || measured ? await getRateCard().catch(() => null) : null;
    const entries = card ? buildCatalogue(card.rates, card.stairs, card.materials) : [];
    const base = card ? stairBaseLine(entries) : null;
    if (options.length > 0) {
      const r = await fillVersion(versionId, {
        quoteRecordId: quoteId,
        customerName: "",
        siteAddress: "",
        siteCity: "",
        ghlContactId: null,
        ghlOpportunityId: null,
        addressStatus: null,
        projectNumber: null,
        notionProjectUrl: null,
        discountRate: 0,
        showHst: true,
        options: options.map((o, i) => ({
          id: `opt_quick_${i + 1}`,
          // Named for what it installs (2026-10-31), never "Preliminary": the basis is the version's and changes when measured.
          name: o.name,
          description: o.description,
          // No option is marked Recommended for you (Albert, 2026-11-06: "There should never be a 'recommended' option
          // selected automatically"); staff mark one in the editor if they want.
          recommended: false,
          ...(o.scope ? { scope: o.scope } : {}),
          lines: o.scope === "Stairs" ? (base ? [...o.lines, base] : o.lines) : measured ? withDelivery(o, entries) : o.lines,
        })),
      });
      if (r.ok) filled = true;
      else problems.push(`the lines weren't saved (${r.message})`);
    }
    if (problems.length > 0) await noteOnQuote(quoteId, `${today}: from the quick form, left out: ${problems.join("; ")}.`);
    return filled;
  } catch (e) {
    console.error("fillFromQuickForm", e);
    await noteOnQuote(quoteId, `${today}: the quick form's lines couldn't be added (${e instanceof Error ? e.message.slice(0, 120) : "error"}). Add them in the editor.`).catch(() => undefined);
    return false;
  }
}

/**
 * Each quick-form option priced from Airtable, as the editor's option needs it: distinct names,
 * the staircases' customer wording, the lines (with cost snapshots) and what was left out. Used by
 * a new preliminary and by the editor's "+ From quick form" (`quickOptionAction` in src/app/q/[id]/actions.ts).
 */
export async function buildQuickOptions(works: QuickWork[]) {
  await requireQuoter();
  const [choices, products, profileRows] = await Promise.all([getQuickForm(), quickProducts(works.flatMap((w) => w.rows.flatMap((r) => (r.productId ? [r.productId] : [])))), getQuickProfiles()]);
  const profiles = new Map(profileRows.map((p) => [p.id, p]));
  // Flooring and stairs on one tab are two options (Albert, 2026-11-06), the stairs one scoped Stairs.
  const built = splitScopes(works).map(({ work: w, stairs }) => ({ stairs, b: buildPreliminary(choices, w, products, profiles) }));
  const names = distinctNames(built.map(({ b }) => b));
  return built.map(({ stairs, b }, i) => ({
    name: names[i],
    scope: stairs ? ("Stairs" as const) : null,
    // The wording names each Stair Profile on the option (2026-11-07), written from the lines it got.
    description: profileWording(profileUses(b.lines, profileRows.map((p) => ({ id: p.id, name: p.name, type: p.type, method: p.method, standardItemId: p.lines[0]?.sourceId ?? null })))),
    lines: b.lines,
    skipped: b.skipped,
    needsGlue: b.needsGlue,
  }));
}

/** A flooring option's Delivery line on a measured version 1 (the same rule as `withFees()`), when the card still has it. */
function withDelivery(o: { name: string; description: string; lines: EditorLine[] }, entries: CardEntry[]): EditorLine[] {
  const fee = feeFor({ id: "new", name: o.name, description: o.description, recommended: false, serviceLevel: "Standard", crew: null, lines: o.lines }, entries, true);
  return fee ? [...o.lines, fee] : o.lines;
}

async function noteOnQuote(quoteId: string, line: string) {
  const current = await getRecord(T.quotes, quoteId);
  await updateRecord(T.quotes, quoteId, { [QUOTE.notes]: [str(current.fields[QUOTE.notes]), line].filter(Boolean).join("\n") });
}

/**
 * Tell GHL about the new quote through Make: create the contact and opportunity if they don't
 * exist, put the quote number on the opportunity, record the timing answer, set the lead stage.
 * Never fails the quote: if Make is off or doesn't confirm, the quote stays as it is (Needs
 * linking when it has no opportunity) and the note says what didn't happen.
 */
async function pushToGhl(
  quoteId: string,
  quoteNo: string,
  name: string,
  req: NewQuoteRequest,
  who: { first: string | null; last: string | null; phone: string | null; email: string | null; address: string | null; city: string | null },
  linkedOpp: { id: string; pipelineId: string | null; source?: string | null } | null,
  today: string,
  existing: { origin: string | null; source: string | null } | null = null,
): Promise<string | null> {
  if (!makeConfigured()) return linkedOpp?.id ?? null;
  try {
    const sent = await sendToGhl(
      buildGhlRequest({
        quoteNumber: quoteNo,
        opportunityName: name,
        timing: req.timing,
        contactId: req.contactId,
        opportunity: linkedOpp,
        newContact: req.contactId ? null : { firstName: who.first, lastName: who.last, phone: who.phone, email: who.email, address: who.address, city: who.city },
        // Only a confirmed site goes on the opportunity; GHL's own workflow fills a blank one from
        // the contact, and booking confirms it (2026-10-15).
        site: req.addressConfirmed ? { address: who.address, city: who.city } : { address: null, city: null },
        origin: req.origin,
        existing,
      }),
    );
    if (!linkedOpp) {
      await updateRecord(T.quotes, quoteId, {
        [QUOTE.ghlContactId]: sent.contactId,
        [QUOTE.ghlOpportunityId]: sent.opportunityId,
        [QUOTE.linkStatus]: "Linked",
      });
      // Appended, never written whole: the building and project description are already on the notes.
      await noteOnQuote(quoteId, `${today}: GHL ${req.contactId ? "opportunity" : "contact and opportunity"} created by the quote app.`);
      return sent.opportunityId ?? null;
    }
    return linkedOpp.id;
  } catch (e) {
    console.error("pushToGhl", e);
    await noteOnQuote(
      quoteId,
      `${today}: the quote app couldn't update GHL (${e instanceof Error ? e.message.slice(0, 160) : "unknown error"}). ${
        linkedOpp ? "Add the quote number to the opportunity by hand." : "Create the opportunity in GHL and link it."
      }`,
    ).catch(() => undefined);
    return linkedOpp?.id ?? null;
  }
}

/**
 * A repeat customer's new site onto their GHL contact (2026-12-17): the contact's address is where the next
 * appointment is, and this is the next job. Make's link route (the same one Address arrived and a won job's address
 * use), so it needs the job's opportunity; without one the note says to do it by hand. Never fails the quote, and the
 * opportunity's Project Address is left alone unless the site was confirmed (pushToGhl() already sent it then).
 */
async function newSiteOnContact(
  quoteId: string,
  contactId: string,
  opportunityId: string | null,
  quoteNo: string,
  site: { address: string; city: string | null },
  today: string,
): Promise<void> {
  const where = [site.address, site.city].filter(Boolean).join(", ");
  if (!makeConfigured() || !opportunityId) {
    await noteOnQuote(quoteId, `${today}: new site ${where}, not the contact's address. Put it on the GHL contact by hand.`).catch(() => undefined);
    return;
  }
  try {
    await sendToGhl(buildContactStreet({ contactId, opportunityId, quoteNumber: quoteNo, address: { line1: site.address, city: site.city } }));
    await noteOnQuote(quoteId, `${today}: new site ${where}, put on the GHL contact (the contact's old address is another quote's site).`);
  } catch (e) {
    console.error("newSiteOnContact", e);
    await noteOnQuote(quoteId, `${today}: new site ${where}; the quote app couldn't put it on the GHL contact. Do it by hand.`).catch(() => undefined);
  }
}
