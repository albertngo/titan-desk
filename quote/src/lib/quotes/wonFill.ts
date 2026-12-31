import "server-only";
import { after } from "next/server";
import { staffQuoteLink } from "@/lib/accept/settings";
import { fillWonProject, projectFillOn } from "@/lib/notion/projectFill";
import { assignedFrom, projectTypeOf, type Assigned, type FillFacts } from "@/lib/projects/wonFill";
import { requireQuoter } from "@/lib/auth";
import { contractOptions } from "./externalCosts";
import type { Quote, QuoteOption } from "./types";

/**
 * A won job's Notion project filled from its quote (Albert, 2026-12-06; vault
 * `05_decisions/2026-12-06-quote-app-fills-won-notion-project`): installers, Assign Disposal, Assign Delivery, Project
 * Type, address, Quote Link and CompanyCam Link, each only when empty. Run each time a won quote is opened (which is also
 * when it first picks up its PP number and Notion page) and when a change is sent, where a contractor swap also moves
 * the people Notion still holds from the quote (`2026-12-06-change-order-contractor-swap-updates-notion`). The quote is
 * read while the person is signed in; the Notion write runs after the answer. Rules: src/lib/projects/wonFill.ts.
 */

type Link = NonNullable<Quote["link"]>;

export function factsFrom(link: Link, quote: Pick<Quote, "id" | "siteAddress" | "siteCity">, options: QuoteOption[]): FillFacts {
  const live = options.filter((o) => !o.notOffered && o.lines.some((l) => l.include));
  return {
    assigned: assignedFrom(live),
    projectType: projectTypeOf(live),
    street: quote.siteAddress,
    city: quote.siteCity,
    quoteLink: staffQuoteLink(link.contractVersionId ?? quote.id),
    camUrl: link.companyCamUrl,
  };
}

const log = (what: string, quoteRecordId: string) => (r: Awaited<ReturnType<typeof fillWonProject>>) => {
  if (!r.ok) console.error(what, quoteRecordId, r.message);
  else for (const n of r.notes) console.warn(what, quoteRecordId, n);
};

/** A won quote, opened: fill its Notion project's empty fields after the page has drawn. Never throws. */
export async function fillOnOpen(quote: Quote): Promise<void> {
  await requireQuoter();
  const link = quote.link;
  if (!link?.notionProjectUrl || !link.projectNumber?.trim() || !link.contractVersionId || !projectFillOn()) return;
  try {
    const options = await contractOptions(link.quoteRecordId, [quote]);
    if (!options.length) return;
    const facts = factsFrom(link, quote, options);
    const url = link.notionProjectUrl;
    after(() => fillWonProject(url, facts).then(log("won project fill", link.quoteRecordId)));
  } catch (e) {
    console.error("won project fill", link.quoteRecordId, e instanceof Error ? e.message.slice(0, 200) : "error");
  }
}

/**
 * A project made before acceptance (2026-12-30): the same fill, only when empty. The people only when one option is
 * offered, since with several nobody has picked yet; the site only once it is confirmed.
 */
export function fillEarly(quote: Quote, projectUrl: string): void {
  const link = quote.link;
  if (!link || !projectFillOn()) return;
  const facts = factsFrom(link, quote, quote.options);
  const confirmed = link.addressStatus === "Confirmed";
  const one = quote.options.filter((o) => !o.notOffered).length === 1;
  const early: FillFacts = { ...facts, ...(confirmed ? {} : { street: null, city: null }), ...(one ? {} : { assigned: { install: [], disposal: [], delivery: [] } }) };
  after(() => fillWonProject(projectUrl, early).then(log("early project fill", link.quoteRecordId)));
}

/** Who the contract has on each kind of work before a change replaces it; null when it can't be read. */
export async function assignedBefore(quoteRecordId: string): Promise<Assigned | null> {
  await requireQuoter();
  try {
    const options = await contractOptions(quoteRecordId);
    return options.length ? assignedFrom(options) : null;
  } catch {
    return null;
  }
}

/** A change sent on a won job: fill and, where the change moved people Notion still holds, swap them. Never throws. */
export function fillOnChange(quote: Quote, options: QuoteOption[], previous: Assigned | null): void {
  const link = quote.link;
  if (!link?.notionProjectUrl || !projectFillOn()) return;
  const facts = factsFrom({ ...link, contractVersionId: quote.id }, quote, options);
  const url = link.notionProjectUrl;
  after(() => fillWonProject(url, facts, previous ?? undefined).then(log("won project fill on change", link.quoteRecordId)));
}
