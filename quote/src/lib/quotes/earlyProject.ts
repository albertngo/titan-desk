import "server-only";
import { staffQuoteLink } from "@/lib/accept/settings";
import { getRecord, updateRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { requireQuoter, requireQuoterPerson } from "@/lib/auth";
import { optionHst, optionTotals } from "@/lib/calc";
import { locationUsers, opportunityProject } from "@/lib/ghl/client";
import { ghlContactUrl } from "@/lib/ghl/ids";
import { findOrMakeProject, markProjectAccepted, projectCreateOn } from "@/lib/notion/projectCreate";
import { notionPageId } from "@/lib/notion/rows";
import { canMakeProject } from "@/lib/projects/early";
import { getQuote } from "./load";
import type { Quote } from "./types";
import { str } from "./values";
import { fillEarly } from "./wonFill";

/**
 * Create Notion project (Albert, 2026-12-30: "alongside the 'create CompanyCam' one… create the project and link the PP
 * without accepting the project"). Makes the job's Titan Projects row now, or links the one its GHL opportunity already
 * has, and keeps the page on Quotes → Notion Project URL. Nothing is accepted, sent or moved in GHL, and Quotes →
 * Project Number stays blank until the quote is accepted (why: src/lib/projects/early.ts). Rules and names there.
 */

export type EarlyProjectResult = { ok: true; message: string } | { ok: false; message: string };

const why = (e: unknown) => (e instanceof Error ? e.message.slice(0, 200) : "error");

export async function createEarlyProject(versionId: string): Promise<EarlyProjectResult> {
  const who = await requireQuoterPerson();
  if (!projectCreateOn()) return { ok: false, message: "Notion isn't connected on this deployment." };
  const quote = /^rec[A-Za-z0-9]{14}$/.test(versionId) ? await getQuote(versionId) : null;
  const link = quote?.link;
  if (!quote || !link) return { ok: false, message: "That quote couldn't be found." };
  const accepted = Boolean(link.contractVersionId || (quote.acceptance && !quote.acceptance.cancelled));
  if (accepted) return { ok: false, message: "This quote is accepted: its Notion project is made automatically." };
  if (!canMakeProject({ ...link, accepted })) return { ok: false, message: link.ghlContactId ? "This quote already has its Notion project." : "Link this quote to its GHL contact first." };
  // Without the opportunity, acceptance couldn't tell this project is the job's, and would make a second one.
  if (!link.ghlOpportunityId) return { ok: false, message: "Link this quote to its GHL opportunity first, so accepting it later finds this project." };

  try {
    const job = await opportunityProject(link.ghlOpportunityId);
    if (!job) return { ok: false, message: "GHL doesn't have this quote's opportunity any more. Link the quote again first." };
    if (job.status === "won") return { ok: false, message: "GHL already has this job as won, so its Notion project is made automatically. Reload the quote in a minute." };
    const offered = quote.options.filter((o) => !o.notOffered);
    const confirmed = link.addressStatus === "Confirmed";
    const users = job.assignedTo ? await locationUsers().catch(() => []) : [];
    const made = await findOrMakeProject({
      customer: [link.firstName, link.lastName].filter(Boolean).join(" ") || quote.customerName || "Customer",
      // An unconfirmed site is only the contact's address, which for a repeat customer is their last job's.
      street: confirmed ? quote.siteAddress : null,
      city: confirmed ? quote.siteCity : null,
      phone: link.phone,
      opportunityId: link.ghlOpportunityId,
      contactUrl: ghlContactUrl(link.ghlContactId!),
      quoteLink: staffQuoteLink(quote.id),
      camUrl: link.companyCamUrl,
      today: new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }),
      value: offered.length === 1 ? optionTotals(offered[0].lines, quote.discountRate, optionHst(quote, offered[0])).total : null,
      source: job.source,
      salesPerson: users.find((u) => u.id === job.assignedTo)?.name ?? null,
    });
    if (!made.ok) return made;

    const pp = made.projectNumber ?? "The project";
    const fresh = await getRecord(T.quotes, link.quoteRecordId);
    // The Titan Ledger reads this line daily (titan-agents scripts/staff_activity_pull.py): keep its words, and the email.
    const line = `${new Date().toISOString()}: Notion project ${made.projectNumber ?? ""} ${made.made ? "made" : "linked"} before acceptance by ${who.email}, from the quote app.`.replace("  ", " ");
    try {
      await updateRecord(T.quotes, link.quoteRecordId, { [QUOTE.notionProjectUrl]: made.url, [QUOTE.notes]: [str(fresh.fields[QUOTE.notes]), line].filter(Boolean).join("\n") });
    } catch (e) {
      return { ok: false, message: `${pp} is in Notion, but couldn't be linked to the quote (${why(e)}). Press Create Notion project again: it links that one, never a second.` };
    }
    fillEarly(quote, made.url);
    return { ok: true, message: `${pp} is ${made.made ? "made" : "already in Notion, so it's now linked"}. It's marked Not accepted yet; accepting the quote keeps this project.${confirmed || !quote.siteAddress ? "" : " The address was left out because it isn't confirmed."}` };
  } catch (e) {
    return { ok: false, message: `The Notion project wasn't linked (${why(e)}). Try again in a moment.` };
  }
}

/**
 * A quote whose project was made early is accepted now: Notion's mark, value and quote link follow. `quote` is whichever
 * version was opened; the accepted figures are the accepted version's.
 */
export async function acceptedOnProject(quote: Quote): Promise<(() => Promise<void>) | null> {
  await requireQuoter();
  const link = quote.link;
  const pageId = notionPageId(link?.notionProjectUrl);
  if (!link || !pageId) return null;
  let total: number | null = null;
  let version: string | null = null;
  if (link.contractVersionId) {
    const contract = quote.id === link.contractVersionId ? quote : await getQuote(link.contractVersionId);
    version = contract?.id ?? null;
    if (contract?.acceptance && !contract.acceptance.cancelled) total = contract.acceptance.totals.total;
  }
  return () => markProjectAccepted(pageId, { total, quoteLink: version ? staffQuoteLink(version) : null });
}
