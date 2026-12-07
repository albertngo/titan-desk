import "server-only";
import { updateRecord } from "@/lib/airtable/client";
import { T } from "@/lib/airtable/fields";
import { requireQuoterPerson } from "@/lib/auth";
import { attachedFiles } from "@/lib/files/attach";
import { pickable, type PickDoc } from "@/lib/files/docs";
import { readFilesEmail, sentWords } from "@/lib/files/emailPlan";
import { companyDocs } from "@/lib/files/live";
import { addContactNote, makeConfigured, sendMessage } from "@/lib/make/client";
import { companyFilesEmailMessage, officeFromAttempts } from "@/lib/send/plan";
import { authorFields } from "./history";
import { getQuote } from "./load";
import { refreshFromGhl } from "./refresh";
import { letterhead } from "./send";

/**
 * Email company files (Albert, 2026-12-07: "a button that will email out to the contact selected files... things from
 * the Company Files (Warranty, Insurance and Terms) section (or others added on later)"; vault
 * `05_decisions/2026-12-07-quote-email-company-files`). The editor's popup: the documents ticked go to the quote's GHL
 * contact as attached PDFs ("PDFs"), Cc'd to any addresses typed. From the office, the person signed in cc'd (Albert,
 * 2026-12-07: so a condo board it is forwarded to replies to the shared inbox). Site sheets and staff guides are never offered. Afterwards a GHL contact note and an Edit Log line on the version say what went.
 */

const REC_ID = /^rec[A-Za-z0-9]{14}$/;

export type CompanyFilesPick = { ok: true; docs: PickDoc[]; to: { name: string | null; email: string | null } } | { ok: false; message: string };
export type CompanyFilesSent = { ok: true; message: string } | { ok: false; message: string };

/** What the popup offers, and who it would go to. */
export async function companyFilesPick(versionId: string): Promise<CompanyFilesPick> {
  await requireQuoterPerson();
  if (!REC_ID.test(versionId)) return { ok: false, message: "That request didn't make sense. Reload the page." };
  const quote = await getQuote(versionId);
  if (!quote?.link?.ghlContactId) return { ok: false, message: "This quote isn't on a GHL contact yet, so there's no one to email." };
  const docs = pickable(await companyDocs());
  if (docs.length === 0) return { ok: false, message: "No company files can be read right now. Try again in a minute." };
  const name = [quote.link.firstName, quote.link.lastName].filter(Boolean).join(" ") || quote.link.displayName || null;
  return { ok: true, docs, to: { name, email: quote.link.email } };
}

export async function emailCompanyFiles(versionId: string, raw: unknown): Promise<CompanyFilesSent> {
  const person = await requireQuoterPerson();
  if (!REC_ID.test(versionId)) return { ok: false, message: "That request didn't make sense. Reload the page." };
  const read = readFilesEmail(raw);
  if (!read.ok) return read;
  const { kinds, cc, note } = read.input;
  if (!makeConfigured()) return { ok: false, message: "Sending isn't switched on for this deployment." };
  const loaded = await getQuote(versionId);
  if (!loaded?.link?.ghlContactId) return { ok: false, message: "This quote isn't on a GHL contact yet, so there's no one to email." };
  // The freshest address from GHL: that is where GHL will send it.
  const quote = await refreshFromGhl(loaded, { fillProject: false });
  if (!quote.link?.email) return { ok: false, message: "This contact has no email address in GHL. Add one there, then try again." };
  const contactId = quote.link.ghlContactId!;

  const { files, missing } = await attachedFiles(kinds);
  if (missing.length) return { ok: false, message: `Not sent: ${missing.join(", ")} can't be attached on this deployment (the file links aren't set up). Nothing went.` };
  if (files.length === 0) return { ok: false, message: "Those files are no longer offered. Reopen the popup and pick again." };

  const company = letterhead();
  const attempts = officeFromAttempts(company.email);
  if (!attempts.length) return { ok: false, message: "The office email (QUOTE_COMPANY_EMAIL) isn't set for this deployment, so the files can't go from the office. Nothing went." };
  const office = attempts.at(-1)!;
  const me = person.email.trim().toLowerCase();
  const ccAll = [...new Set([...(me !== office ? [me] : []), ...cc.map((c) => c.toLowerCase())])];
  let last: unknown = null;
  let sentFrom: string | null = null;
  for (const emailFrom of attempts) {
    try {
      await sendMessage(companyFilesEmailMessage({ company }, files, { contactId, firstName: quote.link.firstName }, { emailFrom, cc: ccAll, note, quoteNumber: quote.link.quoteNumber }));
      sentFrom = emailFrom;
      last = null;
      break;
    } catch (e) {
      last = e;
    }
  }
  if (last) return { ok: false, message: `Not sent: ${last instanceof Error ? last.message : String(last)}` };

  const titles = files.map((f) => f.title);
  const words = sentWords(titles, cc);
  const notes: string[] = [];
  try {
    await addContactNote(contactId, `${words}. From ${sentFrom ?? office}, by ${person.email}${ccAll.length ? `, cc ${ccAll.join(", ")}` : ""}.${note ? ` Note: ${note}` : ""}`);
  } catch {
    notes.push("The GHL contact note couldn't be added.");
  }
  try {
    await updateRecord(T.versions, quote.id, authorFields(person, new Date(), words, quote.editLog));
  } catch {
    notes.push("The quote's history didn't record it.");
  }
  return { ok: true, message: `Sent to ${quote.link.email} from the office${ccAll.length ? ` (cc ${ccAll.join(", ")})` : ""}.${notes.length ? ` ${notes.join(" ")}` : ""}` };
}
