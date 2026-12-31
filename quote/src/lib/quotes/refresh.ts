import "server-only";
import { requireQuoter } from "@/lib/auth";
import { listRecords, updateRecord } from "@/lib/airtable/client";
import { QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { getContact, ghlConfigured, opportunityProject, opportunitySite } from "@/lib/ghl/client";
import { after } from "next/server";
import { holdStill, newerHolds, takenByAnother, type SiblingQuote } from "@/lib/link/repeatSite";
import { camOlderThanJob, customerRefresh, projectPickup, wonContactFix, wonOutside, wonSiteRefresh, type CustomerPatch } from "@/lib/link/refresh";
import { notionPageId } from "@/lib/notion/rows";
import { projectSite, projectStatusOn } from "@/lib/notion/projectStatus";
import { getQuote } from "./load";
import { syncWonContact } from "./wonContact";
import { contractOptions, externalFor, pushExternal } from "./externalCosts";
import { acceptedOnProject } from "./earlyProject";
import { fillOnOpen } from "./wonFill";
import { camProjectCreatedAt } from "./companycam";
import { camFollowsSite } from "./camAddress";
import type { Quote } from "./types";

/**
 * GHL owns the customer, so a quote's name, phone, email and address are copies. Each time a
 * quote is opened this reads GHL and brings the copy up to date (rules: src/lib/link/refresh.ts). A won job's
 * address is read from its Notion project instead (2026-11-29, `wonSiteRefresh()`), and put on the GHL contact when
 * the contact has another (`syncWonContact()` in ./wonContact.ts, after the page has drawn).
 * GHL being slow or down never stops the quote opening: the copy is shown as it was.
 */

const FIELD: Record<keyof CustomerPatch, string> = {
  firstName: QUOTE.firstName,
  lastName: QUOTE.lastName,
  phone: QUOTE.phone,
  email: QUOTE.email,
  siteAddress: QUOTE.siteAddress,
  siteCity: QUOTE.siteCity,
  addressStatus: QUOTE.addressStatus,
};

/** GHL gets three seconds; past that the quote opens with the copy it has. */
const WAIT_MS = 3000;
const slow = () => new Promise<never>((_, reject) => setTimeout(() => reject(new Error("GHL too slow")), WAIT_MS));

/** The opportunity's CompanyCam project is this job's: made after the opportunity, or either has no date. False when CompanyCam couldn't be asked. */
async function camIsThisJobs(url: string, opportunityCreatedAt: string | null): Promise<boolean> {
  try {
    const made = await Promise.race([camProjectCreatedAt(url), slow()]);
    return !camOlderThanJob(made, opportunityCreatedAt);
  } catch {
    return false;
  }
}

/** How many quotes hold this GHL opportunity (2026-11-26), for `wonOutside()`. */
async function quotesOnOpportunity(opportunityId: string): Promise<number> {
  if (!/^[A-Za-z0-9]+$/.test(opportunityId)) return 0;
  return (await listRecords(T.quotes, { fields: [QUOTE.ghlOpportunityId], filterByFormula: `{${QUOTE.ghlOpportunityId}}='${opportunityId}'` })).length;
}

/**
 * Every quote on one GHL contact, with its site (2026-12-17, ./../link/repeatSite.ts): a contact address that is
 * another quote's site isn't copied, and a won job's address isn't pushed over a newer quote's.
 */
async function contactQuotes(contactId: string): Promise<SiblingQuote[]> {
  if (!/^[A-Za-z0-9]{6,40}$/.test(contactId)) return [];
  const rows = await listRecords(T.quotes, {
    fields: [QUOTE.quoteNumber, QUOTE.versions, QUOTE.siteAddress, QUOTE.projectNumber],
    filterByFormula: `{${QUOTE.ghlContactId}}='${contactId}'`,
  });
  return rows.map((r) => ({
    id: r.id,
    quoteNumber: typeof r.fields[QUOTE.quoteNumber] === "string" ? (r.fields[QUOTE.quoteNumber] as string) : null,
    versionId: Array.isArray(r.fields[QUOTE.versions]) ? ((r.fields[QUOTE.versions] as string[]).at(-1) ?? null) : null,
    siteAddress: typeof r.fields[QUOTE.siteAddress] === "string" ? (r.fields[QUOTE.siteAddress] as string) : null,
    won: typeof r.fields[QUOTE.projectNumber] === "string" && (r.fields[QUOTE.projectNumber] as string).trim() !== "",
    createdTime: r.createdTime,
  }));
}

type RefreshOpts = { fillProject?: boolean };

export async function refreshFromGhl(quote: Quote, opts?: RefreshOpts): Promise<Quote> {
  await requireQuoter();
  const fresh = await refreshCopy(quote);
  // A won quote's Notion project gets what the quote knows, where Notion is empty (2026-12-06, ./wonFill.ts). A send
  // fills it itself, after the change, so the two never race.
  if (opts?.fillProject !== false) await fillOnOpen(fresh);
  return fresh;
}

async function refreshCopy(quote: Quote): Promise<Quote> {
  await requireQuoter();
  const link = quote.link;
  if (!link?.ghlContactId || !ghlConfigured()) return quote;

  const confirmed = link.addressStatus === "Confirmed";
  // An accepted quote waits for its Notion project (2026-10-27): the PP number and page Make writes back
  // onto the opportunity, until it has both. Any linked quote without a CompanyCam link also looks there.
  const accepted = Boolean(link.contractVersionId || (quote.acceptance && !quote.acceptance.cancelled));
  // A quote won outside the app (2026-11-26) waits for its project too: it has an opportunity and no PP number yet.
  const awaitingProject = Boolean(link.ghlOpportunityId) && (!link.projectNumber || !link.notionProjectUrl || !link.companyCamUrl);
  // A won job's site is its Notion project's (2026-11-29): read with GHL, in the same three seconds. Notion failing
  // only skips this part.
  const won = Boolean(link.projectNumber?.trim() && link.notionProjectUrl && projectStatusOn());
  // A Notion project made before acceptance (2026-12-30): its page is on the quote and its PP number isn't yet.
  const early = Boolean(!link.projectNumber?.trim() && link.notionProjectUrl && projectStatusOn());
  let earlyNumber: string | null = null;
  let markAccepted = false;
  // The early PP number is shown, never saved, so it goes on whatever this returns.
  const shown = (q: Quote): Quote => (q.link && !q.link.projectNumber && earlyNumber ? { ...q, link: { ...q.link, earlyProjectNumber: earlyNumber } } : q);
  let patch: CustomerPatch;
  let project: Record<string, string> = {};
  try {
    const [contact, site, live, notionSite, siblings] = await Promise.race([
      Promise.all([
        getContact(link.ghlContactId),
        confirmed && link.ghlOpportunityId ? opportunitySite(link.ghlOpportunityId) : Promise.resolve(null),
        awaitingProject ? opportunityProject(link.ghlOpportunityId!) : Promise.resolve(null),
        won || early ? projectSite(link.notionProjectUrl).catch(() => null) : Promise.resolve(null),
        // A repeat customer (2026-12-17): the contact's other quotes, read unless this site is confirmed and not won.
        confirmed && !won ? Promise.resolve([] as SiblingQuote[]) : contactQuotes(link.ghlContactId).catch(() => [] as SiblingQuote[]),
      ]),
      slow(),
    ]);
    const copy = { ...link, siteAddress: quote.siteAddress, siteCity: quote.siteCity };
    const self = siblings.find((s) => s.id === link.quoteRecordId);
    const taken = self
      ? holdStill(contact?.address, { ...self, siteAddress: quote.siteAddress }, siblings)
      : takenByAnother(contact?.address, { id: link.quoteRecordId, siteAddress: quote.siteAddress }, siblings);
    patch = { ...customerRefresh(copy, contact, site, taken), ...wonSiteRefresh(copy, notionSite) };
    // And the GHL contact follows it (2026-11-29), once the page has drawn, so the write never holds the quote up; never
    // over a newer quote's site (2026-12-17): the contact has moved on to that job.
    const movedOn = self ? newerHolds(contact?.address, self, siblings) : false;
    if (notionSite && !movedOn && wonContactFix(link.projectNumber, contact, notionSite)) {
      const q = { quoteRecordId: link.quoteRecordId, contactId: link.ghlContactId, opportunityId: link.ghlOpportunityId, quoteNumber: link.quoteNumber, projectNumber: link.projectNumber };
      after(() => syncWonContact(q, notionSite).catch((e) => console.error("syncWonContact", q.quoteRecordId, e instanceof Error ? e.message.slice(0, 200) : "error")));
    }
    earlyNumber = early ? (notionSite?.projectNumber ?? null) : null;
    // And the job's CompanyCam project (2026-12-22): a won job's Notion address, once the page has drawn.
    if (won && notionSite?.address && link.companyCamUrl) {
      const cam = { quoteRecordId: link.quoteRecordId, companyCamUrl: link.companyCamUrl };
      after(() => camFollowsSite(cam, notionSite, "notion").then(() => undefined, (e) => console.error("camFollowsSite", cam.quoteRecordId, e instanceof Error ? e.message.slice(0, 200) : "error")));
    }
    // The PP number and Notion page belong to an accepted quote, or one won outside the app (wonOutside()); the CompanyCam
    // link to any linked one.
    const sharing = live && !accepted && live.status === "won" && (live.projectNumber || early) ? await quotesOnOpportunity(link.ghlOpportunityId!) : 0;
    const takesProject = accepted || wonOutside(accepted, live, sharing);
    // A CompanyCam project older than the opportunity is an earlier job's (2026-12-17): not taken. Not dated this time
    // (CompanyCam slow or down): left for the next open, never taken unchecked.
    const camOk = live?.companyCamUrl && !link.companyCamUrl ? await camIsThisJobs(live.companyCamUrl, live.createdAt) : true;
    const job = live && !camOk ? { ...live, companyCamUrl: null } : live;
    // A project made early keeps its own number: from its page, or from GHL only when GHL names that same page.
    const samePage = !early || notionPageId(live?.notionUrl) === notionPageId(link.notionProjectUrl);
    const known = job && early ? { ...job, projectNumber: earlyNumber ?? (samePage ? job.projectNumber : null) } : job;
    markAccepted = Boolean(notionSite?.waiting && (won || takesProject));
    const pp = projectPickup(link, known && !takesProject ? { projectNumber: null, notionUrl: null, companyCamUrl: known.companyCamUrl } : known);
    project = {
      ...(pp.projectNumber ? { [QUOTE.projectNumber]: pp.projectNumber } : {}),
      ...(pp.notionProjectUrl ? { [QUOTE.notionProjectUrl]: pp.notionProjectUrl } : {}),
      ...(pp.companyCamUrl ? { [QUOTE.companyCamUrl]: pp.companyCamUrl } : {}),
    };
  } catch {
    return quote;
  }
  if (markAccepted) {
    try {
      const write = await acceptedOnProject(quote);
      if (write) after(() => write().catch((e) => console.error("project accepted mark", link.quoteRecordId, e instanceof Error ? e.message.slice(0, 200) : "error")));
    } catch (e) {
      console.error("project accepted mark", link.quoteRecordId, e instanceof Error ? e.message.slice(0, 200) : "error");
    }
  }
  const keys = Object.keys(patch) as (keyof CustomerPatch)[];
  if (keys.length === 0 && Object.keys(project).length === 0) return shown(quote);

  try {
    await updateRecord(T.quotes, link.quoteRecordId, { ...Object.fromEntries(keys.map((k) => [FIELD[k], patch[k]])), ...project });
    // With its PP number the accepted version is won: the project exists (2026-10-27).
    if (project[QUOTE.projectNumber] && quote.status === "Accepted") await updateRecord(T.versions, quote.id, { [VERSION.status]: "Won" });
  } catch {
    return shown(quote);
  }
  // The project's Notion page has just arrived on an accepted quote (2026-12-02): its materials bought outside Lightspeed
  // go to Project Costs once the page has drawn. Read now (the reads need the signed-in person), written after.
  // Or its page was made early and the acceptance has just given it its PP number (2026-12-30).
  const pageUrl = project[QUOTE.notionProjectUrl] ?? (project[QUOTE.projectNumber] ? link.notionProjectUrl : null);
  if (pageUrl && accepted) {
    try {
      const wanted = externalFor(await contractOptions(link.quoteRecordId));
      const ref = project[QUOTE.projectNumber] ?? link.projectNumber ?? link.quoteNumber;
      if (wanted.length) after(() => pushExternal({ quoteRecordId: link.quoteRecordId, projectUrl: pageUrl, ref, wanted, occasion: "won" }).then((r) => { if (!r.ok) console.error("external costs on won", link.quoteRecordId, r.message); }));
    } catch (e) {
      console.error("external costs on won", link.quoteRecordId, e instanceof Error ? e.message.slice(0, 200) : "error");
    }
  }
  return shown((await getQuote(quote.id)) ?? quote);
}
