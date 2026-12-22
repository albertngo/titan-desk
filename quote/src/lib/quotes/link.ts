import "server-only";
import { AirtableError, getRecord, updateRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { requireQuoter } from "@/lib/auth";
import { ghlConfigured, opportunitiesForContact, pipelines } from "@/lib/ghl/client";
import { buildLinkJob, buildNewJob } from "@/lib/link/ghlRequest";
import { checkPlacement, confirmAddressCheck, defaultPlacement, linkChoices, placements } from "@/lib/link/linkJob";
import { makeConfigured, sendToGhl } from "@/lib/make/client";
import { after } from "next/server";
import { camFollowsSite } from "./camAddress";
import { quotesByOpportunity } from "./records";
import type { ConfirmAddressResult, JobChoices, LinkJobResult } from "./types";
import { str } from "./values";

/**
 * Linking a quote that says Needs linking to one of the customer's jobs in GHL (2026-10-15).
 * Which jobs may be picked is decided in link/linkJob.ts (pure, tested). The GHL change goes
 * through Make like every other; the quote is marked Linked only once Make confirms it.
 */

const REC_ID = /^rec[A-Za-z0-9]{14}$/;
const GHL_ID = /^[A-Za-z0-9]{6,40}$/;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const appendNote = (old: unknown, line: string) => [str(old), `${today()}: ${line}`].filter(Boolean).join("\n");

async function quoteRecord(id: string) {
  if (!REC_ID.test(id)) return null;
  return getRecord(T.quotes, id).catch((e) => {
    if (e instanceof AirtableError && (e.status === 404 || e.status === 403)) return null;
    throw e;
  });
}

/** Opportunities numbered by the OTHER quote already on each. */
async function takenBy(quoteRecordId: string): Promise<Map<string, string | null>> {
  const byOpp = await quotesByOpportunity();
  return new Map([...byOpp].filter(([, q]) => q.quoteId !== quoteRecordId).map(([opp, q]) => [opp, q.quoteNumber]));
}

/** The jobs this quote can be linked to, labelled for the quote page. */
export async function jobChoices(quoteRecordId: string): Promise<JobChoices> {
  await requireQuoter();
  const quote = await quoteRecord(quoteRecordId);
  if (!quote) return { ok: false, message: "This quote isn't in Airtable any more." };
  const contactId = str(quote.fields[QUOTE.ghlContactId]);
  if (!contactId) return { ok: false, message: "This quote has no GHL contact yet, so there are no opportunities to pick from." };
  if (!ghlConfigured()) return { ok: false, message: "GHL reading isn't set up on this deployment." };
  try {
    const [opps, pipes, taken] = await Promise.all([opportunitiesForContact(contactId), pipelines().catch(() => []), takenBy(quote.id)]);
    const stageName = new Map(pipes.flatMap((p) => p.stages.map((s) => [s.id, s.name] as const)));
    const pipeName = new Map(pipes.map((p) => [p.id, p.name] as const));
    const offered = placements(pipes);
    return {
      ok: true,
      canLink: makeConfigured(),
      placements: offered,
      startAt: defaultPlacement(offered, str(quote.fields[QUOTE.projectTiming])),
      choices: linkChoices(opps, taken, new Date()).map((o) => ({
        id: o.id,
        name: o.name,
        status: o.status,
        pipeline: o.pipelineId ? (pipeName.get(o.pipelineId) ?? null) : null,
        stage: o.stageId ? (stageName.get(o.stageId) ?? null) : null,
        statusChangedAt: o.statusChangedAt,
        siteAddress: o.siteAddress,
        hasCompanyCam: Boolean(o.companyCamUrl),
        reopen: o.reopen,
        takenBy: o.takenBy,
      })),
    };
  } catch (e) {
    console.error("jobChoices", e);
    return { ok: false, message: "GHL didn't answer, so the opportunities can't be listed. Reload the page to try again." };
  }
}

/** Link the quote to the job staff picked: GHL first (through Make), then the quote. */
export async function linkToJob(quoteRecordId: string, opportunityId: string): Promise<LinkJobResult> {
  const email = await requireQuoter();
  if (!GHL_ID.test(opportunityId)) return { ok: false, message: "Pick an opportunity first." };
  const quote = await quoteRecord(quoteRecordId);
  if (!quote) return { ok: false, message: "This quote isn't in Airtable any more." };
  if (str(quote.fields[QUOTE.ghlOpportunityId])) return { ok: false, message: "This quote is already linked to an opportunity. Reload the page." };
  const contactId = str(quote.fields[QUOTE.ghlContactId]);
  if (!contactId) return { ok: false, message: "This quote has no GHL contact, so it can't be linked from here." };
  if (!ghlConfigured() || !makeConfigured()) return { ok: false, message: "Linking isn't switched on for this deployment." };

  const [opps, taken] = await Promise.all([opportunitiesForContact(contactId), takenBy(quote.id)]);
  const job = linkChoices(opps, taken, new Date()).find((o) => o.id === opportunityId);
  if (!job) return { ok: false, message: "That opportunity isn't one of this customer's open or recently closed project opportunities any more. Reload the page." };
  if (job.takenBy) return { ok: false, message: `That opportunity is already quoted as ${job.takenBy}. One opportunity, one quote.` };

  const quoteNo = str(quote.fields[QUOTE.quoteNumber]);
  if (!quoteNo) return { ok: false, message: "This quote has no quote number yet." };
  const confirmed = str(quote.fields[QUOTE.addressStatus]) === "Confirmed";
  const site = confirmed ? { address: str(quote.fields[QUOTE.siteAddress]), city: str(quote.fields[QUOTE.siteCity]) } : null;
  const ourCam = str(quote.fields[QUOTE.companyCamUrl]);
  // A job that already has its own CompanyCam project keeps it; the quote's is noted, not written over it.
  const camClash = Boolean(ourCam && job.companyCamUrl && ourCam !== job.companyCamUrl);
  // The job folder the same way (2026-11-18): a job that has its own keeps it.
  const ourFolder = str(quote.fields[QUOTE.folderUrl]);

  try {
    await sendToGhl(buildLinkJob({ contactId, opportunityId: job.id, reopen: job.reopen, quoteNumber: quoteNo, site, companyCamUrl: job.companyCamUrl ? null : ourCam, folderUrl: job.folderUrl ? null : ourFolder }));
  } catch (e) {
    return { ok: false, message: `GHL wasn't updated (${e instanceof Error ? e.message.slice(0, 120) : "error"}), so nothing was linked. Try again.` };
  }

  const note = [
    `linked by ${email} to "${job.name ?? job.id}" (${job.id}).`,
    job.reopen ? `That opportunity was ${job.status}; it is open again.` : null,
    camClash ? `That opportunity already had its own CompanyCam project (${job.companyCamUrl}); this quote's (${ourCam}) was left off it.` : null,
  ]
    .filter(Boolean)
    .join(" ");
  try {
    await updateRecord(T.quotes, quote.id, {
      [QUOTE.ghlOpportunityId]: job.id,
      [QUOTE.linkStatus]: "Linked",
      [QUOTE.notes]: appendNote(quote.fields[QUOTE.notes], note),
    });
  } catch (e) {
    return { ok: false, message: `GHL was updated, but the quote couldn't be marked Linked (${e instanceof Error ? e.message.slice(0, 120) : "error"}). Set its GHL Opportunity ID to ${job.id} in Airtable.` };
  }
  return { ok: true };
}

/**
 * Make a new GHL opportunity for the quote and link it (Albert, 2026-11-03), for when none of the
 * customer's listed opportunities is this job. In the pipeline and stage staff picked, checked again
 * here against GHL's own list (a project pipeline, never the Won stage: a quote gets there only when
 * the customer accepts it). GHL first, through Make; the quote is marked Linked only once Make returns
 * the new opportunity's id.
 */
export async function createJobForQuote(quoteRecordId: string, pick: unknown): Promise<LinkJobResult> {
  const email = await requireQuoter();
  const quote = await quoteRecord(quoteRecordId);
  if (!quote) return { ok: false, message: "This quote isn't in Airtable any more." };
  if (str(quote.fields[QUOTE.ghlOpportunityId])) return { ok: false, message: "This quote is already linked to an opportunity. Reload the page." };
  const contactId = str(quote.fields[QUOTE.ghlContactId]);
  if (!contactId) return { ok: false, message: "This quote has no GHL contact, so an opportunity can't be made from here." };
  if (!ghlConfigured() || !makeConfigured()) return { ok: false, message: "Creating opportunities isn't switched on for this deployment." };
  const quoteNo = str(quote.fields[QUOTE.quoteNumber]);
  if (!quoteNo) return { ok: false, message: "This quote has no quote number yet." };
  const name = str(quote.fields[QUOTE.displayName]);
  if (!name) return { ok: false, message: "This quote has no name yet, so the opportunity can't be named. Reload the page." };

  let offered;
  try {
    offered = placements(await pipelines());
  } catch {
    return { ok: false, message: "GHL didn't answer, so the pipelines couldn't be checked. Try again." };
  }
  const place = checkPlacement(offered, pick && typeof pick === "object" ? (pick as { pipelineId?: unknown; stageId?: unknown }) : null);
  if (!place.ok) return place;

  const confirmed = str(quote.fields[QUOTE.addressStatus]) === "Confirmed";
  const site = confirmed ? { address: str(quote.fields[QUOTE.siteAddress]), city: str(quote.fields[QUOTE.siteCity]) } : null;
  let opportunityId: string;
  try {
    ({ opportunityId } = await sendToGhl(
      buildNewJob({ contactId, quoteNumber: quoteNo, name, pipelineId: place.pipelineId, stageId: place.stageId, site, companyCamUrl: str(quote.fields[QUOTE.companyCamUrl]), folderUrl: str(quote.fields[QUOTE.folderUrl]) }),
    ));
  } catch (e) {
    return { ok: false, message: `GHL didn't confirm a new opportunity (${e instanceof Error ? e.message.slice(0, 120) : "error"}). Check GHL before trying again, in case it was made.` };
  }

  const note = `GHL opportunity created by ${email} from the quote page (${opportunityId}): ${place.pipeline}, ${place.stage.trim()}.`;
  try {
    await updateRecord(T.quotes, quote.id, {
      [QUOTE.ghlOpportunityId]: opportunityId,
      [QUOTE.linkStatus]: "Linked",
      [QUOTE.notes]: appendNote(quote.fields[QUOTE.notes], note),
    });
  } catch (e) {
    return { ok: false, message: `The opportunity was made in GHL, but the quote couldn't be marked Linked (${e instanceof Error ? e.message.slice(0, 120) : "error"}). Set its GHL Opportunity ID to ${opportunityId} in Airtable; don't make another.` };
  }
  return { ok: true };
}

/**
 * Confirm the quote's address by hand (Albert, 2026-10-15), for a site checked with the customer
 * without a booking. A linked quote sends it to its opportunity through Make first and is confirmed
 * only once Make has; an unlinked one is confirmed now and its opportunity gets it when linked.
 */
export async function confirmAddress(quoteRecordId: string, shown: string): Promise<ConfirmAddressResult> {
  const email = await requireQuoter();
  const quote = await quoteRecord(quoteRecordId);
  if (!quote) return { ok: false, message: "This quote isn't in Airtable any more." };
  const address = str(quote.fields[QUOTE.siteAddress]);
  const check = confirmAddressCheck(
    { siteAddress: address, addressStatus: str(quote.fields[QUOTE.addressStatus]), projectNumber: str(quote.fields[QUOTE.projectNumber]) },
    String(shown ?? "").slice(0, 300),
  );
  if (!check.ok) return check;

  const city = str(quote.fields[QUOTE.siteCity]);
  const opportunityId = str(quote.fields[QUOTE.ghlOpportunityId]);
  const contactId = str(quote.fields[QUOTE.ghlContactId]);
  const quoteNo = str(quote.fields[QUOTE.quoteNumber]);
  let sent = false;
  if (opportunityId && contactId && quoteNo) {
    if (!makeConfigured()) return { ok: false, message: "Sending to GHL isn't switched on for this deployment, so the address wasn't confirmed." };
    try {
      await sendToGhl(buildLinkJob({ contactId, opportunityId, reopen: false, quoteNumber: quoteNo, site: { address, city }, companyCamUrl: null }));
      sent = true;
    } catch (e) {
      return { ok: false, message: `GHL wasn't updated (${e instanceof Error ? e.message.slice(0, 120) : "error"}), so the address wasn't confirmed. Try again.` };
    }
  }
  const where = [address, city].filter(Boolean).join(", ");
  try {
    await updateRecord(T.quotes, quote.id, {
      [QUOTE.addressStatus]: "Confirmed",
      [QUOTE.notes]: appendNote(quote.fields[QUOTE.notes], `address confirmed by ${email}: ${where}.${sent ? " Sent to the GHL opportunity." : " Not linked yet: the opportunity gets it when linked."}`),
    });
  } catch (e) {
    return {
      ok: false,
      message: `${sent ? "GHL has the address, but the" : "The"} quote couldn't be marked Confirmed (${e instanceof Error ? e.message.slice(0, 120) : "error"}). Try again.`,
    };
  }
  // The job's CompanyCam project takes the confirmed address too (2026-12-22), after the answer; never fails the confirm.
  const cam = { quoteRecordId: quote.id, companyCamUrl: str(quote.fields[QUOTE.companyCamUrl]) };
  if (cam.companyCamUrl) after(() => camFollowsSite(cam, { address, city }, "confirmed").then(() => undefined, (e) => console.error("camFollowsSite", cam.quoteRecordId, e instanceof Error ? e.message.slice(0, 200) : "error")));
  return { ok: true };
}
