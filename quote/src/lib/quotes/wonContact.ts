import "server-only";
import { getRecord, updateRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import { getContact } from "@/lib/ghl/client";
import { buildWonContactAddress } from "@/lib/link/ghlRequest";
import { wonContactFix, type LiveSite } from "@/lib/link/refresh";
import { makeConfigured, sendToGhl } from "@/lib/make/client";
import { str } from "./values";

/**
 * A won job's Notion address onto its GHL contact (Albert, 2026-11-29: "build the contact address sync too"; vault
 * 05_decisions/2026-11-29-quote-won-address-to-ghl-contact). Run by src/lib/quotes/refresh.ts after a won quote's page
 * has drawn, with the Notion project's site it just read. The contact is read again right before the write, and nothing
 * is sent when it already agrees (`wonContactFix()`), so opening the quote again sends nothing. One request through
 * Make's link route (`buildWonContactAddress()`: the contact's street and city, the opportunity's quote number only),
 * then one dated line in the quote's Notes. Writes nothing else.
 */

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const appendNote = (old: unknown, line: string) => [str(old), `${today()}: ${line}`].filter(Boolean).join("\n");

export type WonContactQuote = { quoteRecordId: string; contactId: string; opportunityId: string | null; quoteNumber: string | null; projectNumber: string | null };

export async function syncWonContact(q: WonContactQuote, site: LiveSite): Promise<boolean> {
  // Make's link route needs the job's opportunity.
  if (!makeConfigured() || !q.opportunityId || !q.quoteNumber) return false;
  const fix = wonContactFix(q.projectNumber, await getContact(q.contactId), site);
  if (!fix) return false;

  await sendToGhl(buildWonContactAddress({ contactId: q.contactId, opportunityId: q.opportunityId, quoteNumber: q.quoteNumber, address: fix }));

  const where = [fix.line1, fix.city].filter(Boolean).join(", ");
  const line = [
    `GHL contact's address set to the Notion project's: ${where}${fix.was ? ` (was ${fix.was})` : ""}.`,
    fix.postalCode ? `Its postal code ${fix.postalCode} was kept: check it.` : null,
  ];
  const current = await getRecord(T.quotes, q.quoteRecordId);
  await updateRecord(T.quotes, q.quoteRecordId, { [QUOTE.notes]: appendNote(current.fields[QUOTE.notes], line.filter(Boolean).join(" ")) });
  return true;
}
