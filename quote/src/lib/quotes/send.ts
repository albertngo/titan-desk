import "server-only";
import { saveTypedItems } from "@/lib/quotes/customItems";
import { listByIds, updateRecord, updateRecords } from "@/lib/airtable/client";
import { QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { requireQuoter, requireQuoterPerson } from "@/lib/auth";
import { fromQuote } from "@/lib/editor/model";
import { etransferEmail, staffQuoteLink } from "@/lib/accept/settings";
import { acceptTerms } from "@/lib/accept/live";
import { BOOKING_URLS } from "@/lib/ghl/ids";
import { followUpTagBodies, sentComment } from "@/lib/activity/track";
import { parseAcceptance } from "@/lib/accept/plan";
import { changeSummary } from "@/lib/change/diff";
import { contractOn, contractVersions, fromChange, joinChange, serializeContract } from "@/lib/contract/model";
import { cleanPayments } from "@/lib/billing/doc";
import { paymentsReaderOn, projectPayments } from "@/lib/notion/payments";
import { buildContract, buildValue } from "@/lib/link/ghlRequest";
import { sentValue } from "./group";
import { addContactNote, makeConfigured, sendMessage, sendToGhl, setContactOwner, setFollowUpTags } from "@/lib/make/client";
import { assignBody, followBody, ownerMissedWords, ownerStep } from "@/lib/send/owner";
import { acceptedPdfName, COPY_MAX_CHARS, customerCopy, offersPdf, parseCopy, pdfName, serializeCopy, torontoToday, type CustomerCopy, type Letterhead } from "@/lib/send/copy";
import { getContact, ghlConfigured, locationUsers } from "@/lib/ghl/client";
import { quoterAllowlist } from "@/lib/access";
import { canMarkSent, lastSentOf, lastSentWay, MARKED_SENT, resolveSender, sendAsChoices, type LastSentWay, type SendAsChoice } from "@/lib/send/sendAs";
import { settings } from "@/lib/settings/settings";
import { changeEmailMessage, changeSmsMessage, companyFilesEmailMessage, officeFromAttempts, fromTheirNumber, textFromFor, chooseOptions, chosenWords, customerLinks, emailFromFor, emailMessage, fromAttempts, noNumberWords, noSenderWords, isToken, newToken, parseOptionIds, parseResend, resendEmailMessage, resendKind, resendProblems, resendSmsMessage, sendProblems, smsMessage, type Channels, type Sender } from "@/lib/send/plan";
import { authorFields, firstNameOf, type Person } from "./history";
import { cleanStaffNote, withNote } from "./staffNote";
import { loadContract } from "./contract";
import { getQuote } from "./load";
import { refreshFromGhl } from "./refresh";
import { fingerprint } from "./savePlan";
import { changeOptions, externalFor, pushExternal } from "./externalCosts";
import { assignedBefore, fillOnChange } from "./wonFill";
import { after } from "next/server";
import { readKinds } from "@/lib/files/docs";
import { attachedFiles, attachedUploads } from "@/lib/files/attach";
import { attOfKind, QUOTE_PDF_KIND } from "@/lib/files/uploads";
import type { Quote, ResendResult, SendResult } from "./types";
import { ids, str } from "./values";

/**
 * Sending a quote to the customer (milestone 4, Albert 2026-10-15). What may be sent and the
 * message bodies are decided in src/lib/send/ (pure, tested in tests/send.test.ts); this carries
 * it out:
 *
 *   1. checks, against Airtable as it is now and the fingerprint of what the person saw;
 *   2. freezes the customer copy on the version and marks it Sent, in one write, so the version
 *      is locked before anything leaves and a second send is refused;
 *   3. sends the email and/or the text through Make (GHL), each confirmed on its own. The email
 *      goes out from the signed-in quoter's address (2026-10-22, Albert): GHL's `emailFrom`, tried
 *      first as "Albert @ Titan Flooring <albert@…>", then as the bare address, then the location
 *      default, so a sender GHL won't accept never stops a quote going out, the warning says so;
 *   4. if neither went, puts the version back to Draft; if one did, it stays Sent and says which
 *      failed. Older sent versions of the same quote become Superseded, so their links say so;
 *   5. sets the follow-up tag (2026-10-27) and marks the version tracked, so its first open and a
 *      three-day summary are noted in GHL (src/lib/quotes/activity.ts).
 */


const REC_ID = /^rec[A-Za-z0-9]{14}$/;

/** Where customer links point: the customer deployment's address. Unset = sending is off. */
export function customerBase(): string | null {
  const u = process.env.QUOTE_CUSTOMER_URL?.trim();
  return u && /^https:\/\/[^\s/]+/.test(u) ? u : null;
}

/** The office's address (payment requests, 2026-11-27: "default is office"): the letterhead email, or null when unset. */
export const officeEmail = (): string | null => letterhead().email?.trim().toLowerCase() || null;

/**
 * What a payment request sent as the office goes from (Albert, 2026-11-28: shown in the Send as dropdown): the office's
 * email, and the office's own GHL number for a text (a text goes only from the sender's own number, 2026-11-05).
 */
export type OfficeFrom = { email: string | null; emailFrom: string | null; textFrom: string | null };

export async function officeSendsFrom(): Promise<OfficeFrom> {
  await requireQuoterPerson();
  const email = officeEmail();
  if (!email) return { email: null, emailFrom: null, textFrom: null };
  const users = ghlConfigured() ? await locationUsers().catch(() => []) : [];
  return { email, emailFrom: emailFromFor(senderOf({ email, name: null }), letterhead().email, false), textFrom: textFromFor(email, users) };
}

/** The letterhead printed on every quote, from this deployment's settings (no real details live in the repo). */
export function letterhead(): Letterhead {
  const v = (k: string) => process.env[k]?.trim() || null;
  return {
    name: v("QUOTE_COMPANY_NAME") ?? "Titan Flooring",
    address: v("QUOTE_COMPANY_ADDRESS"),
    phone: v("QUOTE_COMPANY_PHONE"),
    email: v("QUOTE_COMPANY_EMAIL"),
    website: v("QUOTE_COMPANY_WEBSITE"),
    logoUrl: logoUrl(),
  };
}

/**
 * The logo in the email's header (2026-10-23): the brand kit's horizontal lockup, shipped in
 * public/brand/ and served by the customer deployment (the public host, no sign-in on /brand/).
 * QUOTE_LOGO_URL overrides it; with neither, the header shows the company name as a wordmark.
 */
function logoUrl(): string | null {
  const override = process.env.QUOTE_LOGO_URL?.trim();
  if (override && /^https:\/\//.test(override)) return override;
  const base = customerBase();
  return base ? `${base.replace(/\/+$/, "")}/brand/titan-flooring-logo.png` : null;
}

/**
 * Whether the email should say "press Accept" (2026-10-27): the terms are in the app and the deposit
 * address is set. The keys on both deployments go in on the same day the terms PDF does (go-live).
 */
/** Whether the email may say "press Accept": the Online Acceptance switch, a Project Expectations PDF, and the deposit address. */
const acceptOnline = async () => (await acceptTerms()) !== null && etransferEmail() !== null;

/**
 * A change after acceptance (2026-10-27): its copy carries what changed since the contract it updates,
 * read from the contract as it stands (src/lib/quotes/contract.ts: the options it points at, joined).
 * Null when the contract can't be read, which stops the send.
 */
async function withChange(quote: Quote, copy: CustomerCopy): Promise<CustomerCopy | null> {
  if (!quote.changeNo) return copy;
  const quoteRecordId = quote.link?.quoteRecordId;
  if (!quoteRecordId) return null;
  const loaded = await loadContract(quoteRecordId);
  if (!loaded || contractVersions(loaded.contract).includes(quote.id)) return null;
  const before = loaded.view.options[0];
  // Everything on a change is the project (2026-10-31): new work beside the project as agreed is joined into it.
  const joined = joinChange(copy);
  if (!before || !joined.options[0]) return null;
  return { ...joined, change: changeSummary(quote.changeNo, contractOn(loaded.contract), before, joined.options[0]) };
}

/** What Notion's Master Payments Log shows received for the project; null when it can't be read. */
async function paidSoFar(projectUrl: string | null): Promise<number | null> {
  if (!projectUrl || !paymentsReaderOn()) return null;
  try {
    return Math.round(cleanPayments(await projectPayments(projectUrl)).reduce((t, p) => t + p.amount, 0) * 100) / 100;
  } catch {
    return null;
  }
}

/** The in-store and in-home booking pages a preliminary's email offers: the GHL calendars in src/lib/ghl/ids.ts. */
const booking = () => BOOKING_URLS;

const senderOf = (p: Person): Sender => ({ email: p.email, firstName: firstNameOf(p) });

/** For the Send card: the address the email will go out from, or null when the person signed in can't send email (2026-11-04: never a stand-in). */
export async function sendsFrom(): Promise<string | null> {
  const person = await requireQuoterPerson();
  return emailFromFor(senderOf(person), letterhead().email, false);
}

/** The number the signed-in person's texts go from (2026-11-04): their own GHL number, or null for the main number. */
async function textFrom(email: string | null | undefined): Promise<string | null> {
  if (!ghlConfigured()) return null;
  return textFromFor(email, await locationUsers().catch(() => []));
}

/** For the Send card: the number a text will go from, or null when it goes from GHL's main number. */
export async function textsFrom(): Promise<string | null> {
  const person = await requireQuoterPerson();
  return textFrom(person.email);
}

/**
 * The people the signed-in person may send as (2026-11-05: everyone may pick; Albert is a choice only for Albert). Who
 * nobody else may send as is the Settings page's list since 2026-11-17.
 */
async function senderChoices(me: string): Promise<SendAsChoice[]> {
  const users = ghlConfigured() ? await locationUsers().catch(() => []) : [];
  return sendAsChoices(me, quoterAllowlist(), letterhead().email, users, (await settings()).onlyThemselves);
}

/** Whether the person signed in may mark a quote sent without sending it (Albert, 2026-11-17), for the Send card. */
export async function markSentAllowed(): Promise<boolean> {
  const person = await requireQuoterPerson();
  return canMarkSent(person.email, (await settings()).markSentEmails);
}

/** Who an invoice or receipt email goes out as (2026-11-05), for billing.ts: the person signed in unless they picked someone. */
export async function pickSender(asEmail: unknown) {
  const person = await requireQuoterPerson();
  return senderFor(person, asEmail);
}

/** Who this send goes out as: the person signed in unless they picked someone on their list (2026-11-05). */
async function senderFor(person: Person, asEmail: unknown) {
  if (!asEmail || (typeof asEmail === "string" && asEmail.trim().toLowerCase() === person.email.trim().toLowerCase())) return resolveSender(person, null, []);
  return resolveSender(person, asEmail, await senderChoices(person.email), (await settings()).onlyThemselves);
}

/**
 * For the Send card (2026-11-05): who the person signed in may send as, each with the address the email would go from
 * and the number the text would go from, so the card can show them as they pick; the person signed in first and always
 * the default ("lets make the picker always default to the person logged in"); and who sent this quote last.
 */
export type SendAsCard = {
  me: string;
  choices: { email: string; label: string; emailFrom: string | null; textFrom: string | null }[];
  last: { label: string; version: number | null; on: string | null } | null;
};

export async function sendAsForCard(quote: Pick<Quote, "link"> | null = null): Promise<SendAsCard> {
  const person = await requireQuoterPerson();
  const users = ghlConfigured() ? await locationUsers().catch(() => []) : [];
  const labelOf = (email: string, name: string | null) => {
    const first = firstNameOf({ email, name });
    return first ? `${first} (${email})` : email;
  };
  const choices = sendAsChoices(person.email, quoterAllowlist(), letterhead().email, users, (await settings()).onlyThemselves).map((c) => {
    const as = c.email === person.email.trim().toLowerCase() ? person : { email: c.email, name: c.name };
    return { email: c.email, label: labelOf(c.email, as.name), emailFrom: emailFromFor(senderOf(as), letterhead().email, false), textFrom: textFromFor(c.email, users) };
  });
  const last = await lastSentFor(quote?.link?.quoteRecordId ?? null);
  return {
    me: person.email.trim().toLowerCase(),
    choices,
    last: last ? { label: labelOf(last.email, users.find((u) => u.email === last.email)?.name ?? null), version: last.version, on: last.on } : null,
  };
}

/** How the newest version that went out was sent (2026-11-06), for the Send card's default; null when none or unreadable. */
export async function lastSentWayFor(quoteRecordId: string | null): Promise<LastSentWay | null> {
  await requireQuoter();
  if (!quoteRecordId || !REC_ID.test(quoteRecordId)) return null;
  try {
    const q = await listByIds(T.quotes, [quoteRecordId], [QUOTE.versions]);
    const rows = await listByIds(T.versions, ids(q[0]?.fields[QUOTE.versions]), [VERSION.version, VERSION.sentAt, VERSION.status, VERSION.basis, VERSION.customerCopy]);
    return lastSentWay(rows.map((r) => ({ version: typeof r.fields[VERSION.version] === "number" ? (r.fields[VERSION.version] as number) : null, sentAt: str(r.fields[VERSION.sentAt]), status: str(r.fields[VERSION.status]), basis: str(r.fields[VERSION.basis]), copy: str(r.fields[VERSION.customerCopy]) })));
  } catch {
    return null;
  }
}

/** The newest version of the quote that went out and who sent it; null when none has, or it can't be read. */
async function lastSentFor(quoteRecordId: string | null) {
  if (!quoteRecordId || !REC_ID.test(quoteRecordId)) return null;
  try {
    const q = await listByIds(T.quotes, [quoteRecordId], [QUOTE.versions]);
    const rows = await listByIds(T.versions, ids(q[0]?.fields[QUOTE.versions]), [VERSION.version, VERSION.sentBy, VERSION.sentAt, VERSION.status]);
    return lastSentOf(rows.map((r) => ({ version: typeof r.fields[VERSION.version] === "number" ? (r.fields[VERSION.version] as number) : null, sentBy: str(r.fields[VERSION.sentBy]), sentAt: str(r.fields[VERSION.sentAt]), status: str(r.fields[VERSION.status]) })));
  } catch {
    return null;
  }
}

export type SendReady = { ready: boolean; why: string | null };

/** Whether this deployment can send at all, for the quote page. */
export async function sendingReady(): Promise<SendReady> {
  await requireQuoter();
  if (!makeConfigured()) return { ready: false, why: "The Make step isn't switched on for this deployment." };
  if (!customerBase()) return { ready: false, why: "The customer link address (QUOTE_CUSTOMER_URL) isn't set for this deployment." };
  return { ready: true, why: null };
}

/** The customer link of a version already sent, for the quote page. */
export async function sentLink(token: string | null): Promise<string | null> {
  await requireQuoter();
  const base = customerBase();
  return base && isToken(token) ? customerLinks(base, token, "x").link : null;
}

/**
 * What the customer gets: for a version already sent, the copy frozen on it; for a draft, the
 * copy it would get if sent today. The preview page and PDF show this.
 */
/**
 * `itemised`: preview the breakdown; false, the default, previews the lump sum (Albert, 2026-10-22).
 * `range`: false previews a preliminary's exact price instead of its range (2026-10-27). A sent
 * version shows its frozen copy either way.
 */
export async function previewCopy(versionId: string, validUntil?: string, itemised = false, optionIds: string[] | null = null, range = true, pdf = false): Promise<CustomerCopy | null> {
  await requireQuoter();
  const quote = await getQuote(versionId);
  if (!quote) return null;
  if (quote.status !== "Draft") {
    const stored = await listByIds(T.versions, [quote.id], [VERSION.customerCopy]);
    const frozen = parseCopy(str(stored[0]?.fields[VERSION.customerCopy]));
    if (frozen) return frozen;
  }
  const today = torontoToday(new Date());
  // A draft previews only the options ticked on the Send card (2026-10-24); none matching = all.
  const chosen = chooseOptions(quote, optionIds);
  const copy = customerCopy({ ...(chosen.options.length ? chosen : quote), itemised }, { sentOn: quote.sentAt ?? today, validUntil: quote.changeNo ? null : (validUntil ?? quote.validUntil ?? today), company: letterhead(), range, pdf, stairsLowMargin: (await settings()).stairsRangeLowMargin });
  return (await withChange(quote, copy)) ?? copy;
}

/** The email as it would be sent today, for the staff preview (2026-10-22): placeholder links, the signed-in sender. */
export async function previewEmail(versionId: string, validUntil?: string, itemised = false, pdf = false, optionIds: string[] | null = null, range = true, asEmail: string | null = null): Promise<string | null> {
  const signedIn = await requireQuoterPerson();
  // The preview follows the person picked (2026-11-05: anyone may pick).
  const picked = await senderFor(signedIn, asEmail);
  const person = picked.ok ? picked.sender : signedIn;
  const copy = await previewCopy(versionId, validUntil, itemised, optionIds, range, pdf);
  if (!copy) return null;
  const quote = await getQuote(versionId);
  const base = customerBase() ?? "https://example.invalid";
  const { link } = customerLinks(base, isToken(quote?.customerToken) ? quote!.customerToken! : "x".repeat(32), pdfName(copy));
  const to = { contactId: "preview", firstName: quote?.link?.firstName ?? null, link };
  // Never an attachment (Albert, 2026-10-27), a change included; only the acceptance email carries one.
  const m = copy.change ? changeEmailMessage(copy, to, senderOf(person)) : emailMessage(copy, to, senderOf(person), { booking: booking(), acceptOnline: await acceptOnline() });
  return m.type === "Email" ? m.html : null;
}

function readInput(raw: unknown): { base: string; validUntil: string | null; channels: Channels; itemised: boolean; pdf: boolean; optionIds: string[] | null; range: boolean; staffNote: string | null; files: string[] } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const ch = (r.channels ?? {}) as Record<string, unknown>;
  if (typeof r.base !== "string" || (typeof r.validUntil !== "string" && r.validUntil !== null)) return null;
  // Lump sum unless the sender chose the breakdown (2026-10-22). A null date is a preliminary's; sendProblems refuses it on anything else.
  // `range` (2026-10-27): a preliminary goes as a range unless the sender says false, so a missing value is the range.
  // `pdf` (2026-10-27): the quote page offers the PDF only when the sender ticked it; it is never attached to the email.
  return { base: r.base, validUntil: typeof r.validUntil === "string" ? r.validUntil : null, channels: { email: ch.email === true, sms: ch.sms === true }, itemised: r.itemised === true, pdf: r.pdf === true, optionIds: r.optionIds === undefined || r.optionIds === null ? null : (parseOptionIds(r.optionIds) ?? []), range: r.range !== false, staffNote: cleanStaffNote(r.staffNote), files: readKinds(r.files) };
}

type SendFields = NonNullable<ReturnType<typeof readInput>>;

/**
 * The customer copy a send freezes, and its link: shared by Send and Mark as sent (2026-11-17), so a version marked
 * sent carries exactly what a real send would have.
 */
async function buildCopy(quote: Quote, input: SendFields, today: string, base: string) {
  // A preliminary has no good-until date whatever was sent (Albert, 2026-10-22); its link never expires. Nor does a change (2026-10-27).
  const validUntil = quote.basis === "Preliminary" || quote.changeNo ? null : input.validUntil;
  // A preliminary is always a lump sum and goes as a range unless the sender chose the exact price (2026-10-27).
  const prelim = quote.basis === "Preliminary";
  const itemised = !prelim && input.itemised;
  // Only the options ticked on the Send card go to the customer, everywhere (2026-10-24).
  const plain = customerCopy({ ...chooseOptions(quote, input.optionIds), itemised }, { sentOn: today, validUntil, company: letterhead(), range: input.range, pdf: input.pdf, stairsLowMargin: (await settings()).stairsRangeLowMargin });
  // A change carries what changed since the contract it updates (2026-10-27).
  const changed = await withChange(quote, plain);
  if (!changed) return { ok: false as const, message: "This change can't be sent: the accepted quote it changes couldn't be read. Open the accepted version and try Make a change again." };
  // A change says what has been paid so far and what is left (2026-10-31), from Notion's Master Payments Log.
  const copy = changed.change ? { ...changed, change: { ...changed.change, paid: await paidSoFar(quote.link?.notionProjectUrl ?? null) } } : changed;
  const text = serializeCopy(copy);
  if (text.length > COPY_MAX_CHARS) return { ok: false as const, message: "This quote is too long to send as one copy. Split it into fewer options." };
  const token = isToken(quote.customerToken) ? quote.customerToken : newToken();
  const { link } = customerLinks(base, token, pdfName(copy));
  return { ok: true as const, validUntil, prelim, itemised, copy, text, token, link };
}

export async function sendQuote(versionId: string, raw: unknown): Promise<SendResult> {
  const actor = await requireQuoterPerson();
  // `actor` pressed Send; `person` is who it goes out as: the same, unless they picked someone (2026-11-05).
  const read = readInput(raw);
  if (!REC_ID.test(versionId) || !read) return { ok: false, message: "That request didn't make sense. Reload the page." };
  // The quote's PDF attached to its email (Albert, 2026-12-17): only by email, and their page then offers it too.
  const pdfAttached = read.channels.email && read.files.includes(QUOTE_PDF_KIND);
  const input = pdfAttached ? { ...read, pdf: true } : read;
  const picked = await senderFor(actor, (raw as Record<string, unknown>).as);
  if (!picked.ok) return { ok: false, message: picked.message };
  const person = picked.sender;
  const sender = person.email;
  const ready = await sendingReady();
  const base = customerBase();
  if (!ready.ready || !base) return { ok: false, message: ready.why ?? "Sending isn't switched on." };

  const loaded = await getQuote(versionId);
  if (!loaded) return { ok: false, message: "This version no longer exists." };
  // The freshest email and phone from GHL: that is where GHL will send it.
  const quote = await refreshFromGhl(loaded, { fillProject: false });
  const today = torontoToday(new Date());
  const problems = sendProblems(quote, input, { today, fingerprint: fingerprint(fromQuote(quote)) });
  if (problems.length) return { ok: false, message: "Not sent.", problems };

  const built = await buildCopy(quote, input, today, base);
  if (!built.ok) return { ok: false, message: built.message };
  const { validUntil, prelim, itemised, copy, text, token, link } = built;
  const contactId = quote.link!.ghlContactId!;
  // Company files ticked on the Send card (Albert, 2026-12-07): PDFs in a second, separate email right after the quote's
  // ("easy for clients to forward the email without the quote information"), never with the text. Worked out before the
  // version locks, so a file that can't be attached stops the send instead of going without it.
  // Files uploaded to the quote by hand (2026-12-17) go with them; the quote's own PDF goes on the quote's email instead.
  const company = input.channels.email ? await attachedFiles(input.files.filter((k) => k !== QUOTE_PDF_KIND && !attOfKind(k))) : { files: [], missing: [] };
  const uploaded = input.channels.email ? await attachedUploads(quote.link!.quoteRecordId, input.files) : { files: [], missing: [], gone: 0 };
  const attach = { files: [...company.files, ...uploaded.files], missing: [...company.missing, ...uploaded.missing] };
  if (attach.missing.length) return { ok: false, message: `Not sent: ${attach.missing.join(", ")} can't be attached on this deployment (the file links aren't set up). Untick it, or ask Albert.` };
  if (uploaded.gone) return { ok: false, message: "Not sent: an uploaded file you ticked was removed. Reload the page and pick again." };
  const quotePdfUrl = pdfAttached ? customerLinks(base, token, pdfName(copy)).pdfUrl : null;
  // They go from the office, the sender cc'd (Albert, 2026-12-07).
  const officeFrom = officeFromAttempts(copy.company.email);
  if (attach.files.length && !officeFrom.length) return { ok: false, message: "Not sent: company files go from the office, and the office email (QUOTE_COMPANY_EMAIL) isn't set for this deployment. Untick them, or ask Albert." };

  // Locked and live before anything leaves: the link works the moment a message lands.
  await updateRecord(T.versions, quote.id, {
    [VERSION.customerToken]: token,
    [VERSION.customerCopy]: text,
    [VERSION.itemised]: itemised,
    [VERSION.validUntil]: validUntil,
    [VERSION.status]: "Sent",
    [VERSION.sentAt]: today,
    [VERSION.sentBy]: sender,
    [VERSION.sentTo]: null,
    // Open tracking (2026-10-27): this version's first open and its three-day summary go to GHL.
    [VERSION.trackActivity]: true,
  });

  const sentTo: string[] = [];
  const failed: string[] = [];
  const notes: string[] = [];
  const firstName = quote.link?.firstName ?? null;
  const from = senderOf(person);
  let sentFrom: string | null = null;
  if (input.channels.email) {
    const online = await acceptOnline();
    // From the person sending, named, then bare; never anyone else (2026-11-04).
    const attempts = fromAttempts(from, copy.company.email);
    let last: unknown = attempts.length ? null : new Error(noSenderWords(from.email));
    for (const emailFrom of attempts) {
      try {
        const message = copy.change
          ? changeEmailMessage(copy, { contactId, firstName, link }, from, { emailFrom })
          : emailMessage(copy, { contactId, firstName, link }, from, { emailFrom, booking: booking(), acceptOnline: online });
        // The quote's PDF, ticked under Attach files (2026-12-17): fetched by GHL from its customer link.
        await sendMessage(quotePdfUrl && message.type === "Email" ? { ...message, attachments: [...(message.attachments ?? []), quotePdfUrl] } : message);
        sentTo.push("Email");
        sentFrom = emailFrom;
        last = null;
        break;
      } catch (e) {
        last = e;
      }
    }
    if (last) failed.push(`Email: ${last instanceof Error ? last.message : String(last)}`);
  }
  // The second email, only once the quote's went: from the office, the sender cc'd (Albert, 2026-12-07).
  let filesSent = false;
  if (sentFrom && attach.files.length) {
    const office = officeFrom.at(-1)!;
    const me = from.email.trim().toLowerCase();
    let last: unknown = null;
    for (const emailFrom of officeFrom) {
      try {
        await sendMessage(companyFilesEmailMessage(copy, attach.files, { contactId, firstName }, { emailFrom, withQuote: true, cc: me !== office ? [me] : [], uploaded: uploaded.files.length > 0 }));
        filesSent = true;
        last = null;
        break;
      } catch (e) {
        last = e;
      }
    }
    if (last) notes.push(`The quote went, but the company files email didn't (${last instanceof Error ? last.message : String(last)}). Send them from the ⋯ menu's Email company files.`);
  }
  let textedFrom: string | null = null;
  if (input.channels.sms) {
    try {
      // From the sender's own GHL number only (2026-11-05: "email and text should be aligned"). With none, GHL would pick
      // the number itself, and on 2026-11-05 it picked the number the contact was last texted from, another person's.
      textedFrom = await textFrom(person.email);
      if (!textedFrom) throw new Error(noNumberWords(person.email));
      await sendMessage(fromTheirNumber(copy.change ? changeSmsMessage(copy, { contactId, firstName, link }, from) : smsMessage(copy, { contactId, firstName, link }, from), textedFrom));
      sentTo.push("Text");
    } catch (e) {
      failed.push(`Text: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (sentTo.length === 0) {
    await updateRecord(T.versions, quote.id, {
      [VERSION.status]: "Draft",
      [VERSION.sentAt]: null,
      [VERSION.sentBy]: null,
    }).catch(() => undefined);
    return { ok: false, message: `Nothing was sent, and the version is still a draft. ${failed.join(" ")}` };
  }

  // Right after the email or text, the quote and version, the staff link (never counted as an open) and the quote in
  // the app, as an internal comment on the conversation and the same words as a note on the contact (Albert,
  // 2026-11-05). Tags nobody, and neither stops a send.
  // The staff note from the Send card (2026-11-20) rides on this comment and contact note only: never on anything the customer gets.
  const staffNote = sentComment(quote.link?.quoteNumber ?? null, quote.version, link, staffQuoteLink(quote.id), input.staffNote);
  try {
    await sendMessage({ type: "InternalComment", contactId, message: staffNote, mentions: [] });
  } catch {
    notes.push("The internal comment with the staff link couldn't be posted in GHL; the quote itself went out.");
  }
  try {
    await addContactNote(contactId, staffNote);
  } catch {
    notes.push("The GHL contact note with the staff link couldn't be added; the quote itself went out.");
  }

  try {
    const how = `sent by ${sentTo.join(" and ").toLowerCase()}${sentFrom ? ` from ${sentFrom}` : ""}${sentTo.includes("Text") ? `, text from ${textedFrom}` : ""}${input.pdf ? ", PDF on the quote page" : ""}${pdfAttached && sentTo.includes("Email") ? ", PDF attached to the email" : ""}${filesSent ? `, then ${attach.files.map((f) => f.title).join(", ")} in a separate email from the office` : ""}${chosenWords(quote, input.optionIds) ? `, ${chosenWords(quote, input.optionIds)}` : ""}${prelim && !input.range ? ", exact price, no range" : ""}`;
    await updateRecord(T.versions, quote.id, { [VERSION.sentTo]: sentTo.join(", "), ...authorFields(actor, new Date(), withNote(picked.as ? `${how}, as ${person.email}` : how, input.staffNote), quote.editLog) });
  } catch {
    notes.push("Airtable didn't record how it was sent.");
  }
  // The sender on the contact (Albert, 2026-12-07): assigned if nobody is, else a follower. Never stops a send.
  notes.push(...(await senderOnContact(contactId, person.email)));
  // The follow-up sequence (2026-10-27): both quote-sent tags off, this one's on, so a new version
  // restarts its sequence and a measured quote ends the preliminary's. Never stops a send. A change
  // after acceptance starts no follow-up: the customer already said yes (Won ends the sequences in GHL).
  if (!copy.change) {
    try {
      await setFollowUpTags(contactId, followUpTagBodies(quote.basis));
    } catch {
      notes.push("The follow-up tag couldn't be set in GHL, so no follow-up sequence started; add the quote-sent tag by hand.");
    }
  }
  try {
    await supersedeOlder(quote.link!.quoteRecordId, quote.id);
  } catch {
    notes.push("Older sent versions could not be marked Superseded; do that in Airtable.");
  }
  // A change is the contract now (2026-10-27): the quote points at it, and GHL's value (and, through Make, Notion's) follows it.
  // Anything else sets GHL's value to what went out (2026-11-17).
  notes.push(...(copy.change ? await recordContract(quote, copy, link) : await recordValue(quote, copy)));
  // Typed lines on what went out are saved for next time and logged (Albert, 2026-11-01): new ones as Rate Card / Stair
  // Items rows, switched off and Needs Review, and every one linked to its row. Never stops a send.
  try {
    await saveTypedItems(chooseOptions(quote, input.optionIds).options, { quoteLabel: quote.quoteId ?? "a quote", by: actor.email, on: today });
  } catch {
    notes.push("Typed lines couldn't be saved to the Rate Card for review; the quote itself went out.");
  }
  const warning = [...failed.map((f) => `Not sent by ${f}`), ...notes].join(" ") || null;
  return { ok: true, link, sentTo, warning };
}

/**
 * The person a quote went out as, on its GHL contact (Albert, 2026-12-07: "the person assigned to the customer, as well
 * as the follower, should at least one of them have the person sending out the quote"). Read fresh from GHL right after
 * the send: nobody assigned, they are assigned; someone else assigned, they are added as a follower; already either, nothing.
 * Nobody is ever taken off. Returns the warning words, never throws.
 */
async function senderOnContact(contactId: string, email: string): Promise<string[]> {
  if (!ghlConfigured()) return [];
  const me = email.trim().toLowerCase();
  let user: { id: string; name: string | null } | undefined;
  let contact: Awaited<ReturnType<typeof getContact>>;
  try {
    [user, contact] = await Promise.all([locationUsers().then((us) => us.find((u) => u.email === me)), getContact(contactId)]);
  } catch (e) {
    return [`The quote went, but GHL couldn't be read to put ${me} on the contact (${e instanceof Error ? e.message : String(e)}). Check the assigned user and followers in GHL.`];
  }
  if (!user) return [`${me} isn't a GHL user, so the contact's assigned user and followers were left as they are.`];
  if (!contact) return [];
  const step = ownerStep({ assignedTo: contact.assignedTo ?? null, followers: contact.followers ?? [] }, user.id);
  if (step.kind === "none") return [];
  try {
    await setContactOwner(contactId, { kind: step.kind, body: step.kind === "assign" ? assignBody(step.userId) : followBody(step.userId) });
    return [];
  } catch (e) {
    return [ownerMissedWords(step, user.name ?? me, e instanceof Error ? e.message : String(e))];
  }
}

/**
 * Mark as sent (Albert, 2026-11-17: "for admin ALBERT only. I should be able to mark a quote as sent. without having to
 * actually send it"), for a price the customer already has another way. Only the sign-ins on the Settings page's "Who
 * can mark a quote sent without sending" list. Everything a send does to the app, and nothing it does to the customer:
 *
 *   - the same checks as Send except email and text, and the same frozen copy and link (buildCopy), so the version is
 *     locked, its link works if someone shares it, and Follow up, All quotes and accept treat it as sent;
 *   - Sent By is whoever it was marked as (the Send card's picker, the same rules), Sent To is "Marked sent", and the
 *     Edit Log says who pressed it and that nothing went;
 *   - older sent versions become Superseded, a change becomes the contract, typed lines are saved for review.
 *
 * Nothing goes to the customer: no email, no text, and no follow-up tag (GHL's sequence would message them about a
 * quote the app never sent). Make is used only for GHL's opportunity value, as a send does (the change's contract, or
 * since 2026-11-17 what went out).
 */
export async function markQuoteSent(versionId: string, raw: unknown): Promise<SendResult> {
  const actor = await requireQuoterPerson();
  if (!canMarkSent(actor.email, (await settings()).markSentEmails)) return { ok: false, message: "You can't mark a quote sent without sending it. An admin can add you in Settings." };
  const input = readInput(raw);
  if (!REC_ID.test(versionId) || !input) return { ok: false, message: "That request didn't make sense. Reload the page." };
  const picked = await senderFor(actor, (raw as Record<string, unknown>).as);
  if (!picked.ok) return { ok: false, message: picked.message };
  const person = picked.sender;
  const base = customerBase();
  if (!base) return { ok: false, message: "The customer link address (QUOTE_CUSTOMER_URL) isn't set for this deployment." };

  const quote = await getQuote(versionId);
  if (!quote) return { ok: false, message: "This version no longer exists." };
  const today = torontoToday(new Date());
  const problems = sendProblems(quote, input, { today, fingerprint: fingerprint(fromQuote(quote)), markOnly: true });
  if (problems.length) return { ok: false, message: "Not marked sent.", problems };
  const built = await buildCopy(quote, input, today, base);
  if (!built.ok) return { ok: false, message: built.message };
  const { validUntil, prelim, itemised, copy, text, token, link } = built;

  const how = `marked sent, nothing sent to the customer${input.pdf ? ", PDF on the quote page" : ""}${chosenWords(quote, input.optionIds) ? `, ${chosenWords(quote, input.optionIds)}` : ""}${prelim && !input.range ? ", exact price, no range" : ""}`;
  await updateRecord(T.versions, quote.id, {
    [VERSION.customerToken]: token,
    [VERSION.customerCopy]: text,
    [VERSION.itemised]: itemised,
    [VERSION.validUntil]: validUntil,
    [VERSION.status]: "Sent",
    [VERSION.sentAt]: today,
    [VERSION.sentBy]: person.email,
    [VERSION.sentTo]: MARKED_SENT,
    // Opens are tracked as on any sent version, in case the link is shared by hand.
    [VERSION.trackActivity]: true,
    ...authorFields(actor, new Date(), withNote(picked.as ? `${how}, as ${person.email}` : how, input.staffNote), quote.editLog),
  });

  const notes: string[] = [];
  try {
    await supersedeOlder(quote.link!.quoteRecordId, quote.id);
  } catch {
    notes.push("Older sent versions could not be marked Superseded; do that in Airtable.");
  }
  notes.push(...(copy.change ? await recordContract(quote, copy, link) : await recordValue(quote, copy)));
  try {
    await saveTypedItems(chooseOptions(quote, input.optionIds).options, { quoteLabel: quote.quoteId ?? "a quote", by: actor.email, on: today });
  } catch {
    notes.push("Typed lines couldn't be saved to the Rate Card for review; the quote is marked sent.");
  }
  return { ok: true, link, sentTo: [MARKED_SENT], warning: notes.join(" ") || null };
}

/**
 * Send the link again (Albert, 2026-10-30), when a customer asks for the PDF or has lost the message. The same
 * version, link and frozen copy: no status, date, follow-up tag or supersede changes. Asked with the PDF, its
 * Download button is turned on (the one field of the copy that changes: what they see is otherwise identical)
 * and its link goes in the message, never as an attachment. A line goes in the edit log.
 */
export async function resendQuote(versionId: string, raw: unknown): Promise<ResendResult> {
  const actor = await requireQuoterPerson();
  const input = parseResend(raw);
  if (!REC_ID.test(versionId) || !input) return { ok: false, message: "That request didn't make sense. Reload the page." };
  const picked = await senderFor(actor, raw && typeof raw === "object" ? (raw as Record<string, unknown>).as : null);
  if (!picked.ok) return { ok: false, message: picked.message };
  const person = picked.sender;
  const ready = await sendingReady();
  const base = customerBase();
  if (!ready.ready || !base) return { ok: false, message: ready.why ?? "Sending isn't switched on." };
  const loaded = await getQuote(versionId);
  if (!loaded) return { ok: false, message: "This version no longer exists." };
  const quote = await refreshFromGhl(loaded, { fillProject: false });
  const today = torontoToday(new Date());
  const problems = resendProblems(quote, input, { email: quote.link?.email ?? null, phone: quote.link?.phone ?? null }, today);
  if (problems.length) return { ok: false, message: "Not sent.", problems };
  const contactId = quote.link?.ghlContactId;
  const stored = await listByIds(T.versions, [quote.id], [VERSION.customerCopy, VERSION.acceptance]);
  const frozen = parseCopy(str(stored[0]?.fields[VERSION.customerCopy]));
  if (!frozen || !isToken(quote.customerToken) || !contactId) return { ok: false, message: "This version's sent copy or link couldn't be read, so it can't be sent again. Send a new version instead." };
  // An accepted or won quote (2026-10-30): its link shows the accepted copy and its signed PDF is always there, so nothing is switched on.
  const accepted = quote.status === "Accepted" || quote.status === "Won";
  const a = accepted ? parseAcceptance(str(stored[0]?.fields[VERSION.acceptance])) : null;
  if (accepted && (!a || a.cancelled)) return { ok: false, message: "This version's acceptance couldn't be read, so it can't be sent again." };

  // Attach files on Send again (Albert, 2026-12-17: "The 'send the quote again' should also have the option to attach
  // files"): the quote's PDF on this email, the rest in the office's files email after it, as on the Send card.
  const files = input.channels.email ? (input.files ?? []) : [];
  const pdfAttached = files.includes(QUOTE_PDF_KIND);
  const company = await attachedFiles(files.filter((k) => k !== QUOTE_PDF_KIND && !attOfKind(k)));
  const uploaded = await attachedUploads(quote.link?.quoteRecordId ?? "", files);
  const attach = [...company.files, ...uploaded.files];
  const missingFiles = [...company.missing, ...uploaded.missing];
  if (missingFiles.length) return { ok: false, message: `Not sent: ${missingFiles.join(", ")} can't be attached on this deployment (the file links aren't set up). Untick it, or ask Albert.` };
  if (uploaded.gone) return { ok: false, message: "Not sent: an uploaded file you ticked was removed. Reload the page and pick again." };
  const officeFrom = officeFromAttempts(frozen.company.email);
  if (attach.length && !officeFrom.length) return { ok: false, message: "Not sent: files go from the office, and the office email (QUOTE_COMPANY_EMAIL) isn't set for this deployment. Untick them, or ask Albert." };

  const notes: string[] = [];
  let copy = frozen;
  let turnedOn = false;
  if (!accepted && (input.pdf || pdfAttached) && !offersPdf(frozen)) {
    copy = { ...frozen, pdf: true };
    await updateRecord(T.versions, quote.id, { [VERSION.customerCopy]: serializeCopy(copy) });
    turnedOn = true;
  }
  const { link, pdfUrl } = customerLinks(base, quote.customerToken, accepted ? acceptedPdfName(copy) : pdfName(copy));
  const to = { contactId, firstName: quote.link?.firstName ?? null, link, pdfUrl: input.pdf ? pdfUrl : null, kind: resendKind(quote.status, frozen) };
  const from = senderOf(person);
  const sentTo: string[] = [];
  const failed: string[] = [];
  if (input.channels.email) {
    const attempts = fromAttempts(from, copy.company.email);
    let last: unknown = attempts.length ? null : new Error(noSenderWords(from.email));
    for (const emailFrom of attempts) {
      try {
        const message = resendEmailMessage(copy, to, from, { emailFrom });
        await sendMessage(pdfAttached && message.type === "Email" ? { ...message, attachments: [...new Set([...(message.attachments ?? []), pdfUrl])] } : message);
        sentTo.push("Email");
        last = null;
        break;
      } catch (e) {
        last = e;
      }
    }
    if (last) failed.push(`Email: ${last instanceof Error ? last.message : String(last)}`);
  }
  // The files email, only once this one went: from the office, the sender cc'd (2026-12-17, as the Send card's).
  let filesSent = false;
  if (sentTo.includes("Email") && attach.length) {
    const office = officeFrom.at(-1)!;
    const me = from.email.trim().toLowerCase();
    let last: unknown = null;
    for (const emailFrom of officeFrom) {
      try {
        await sendMessage(companyFilesEmailMessage(copy, attach, { contactId, firstName: quote.link?.firstName ?? null }, { emailFrom, withQuote: true, cc: me !== office ? [me] : [], uploaded: uploaded.files.length > 0 }));
        filesSent = true;
        last = null;
        break;
      } catch (e) {
        last = e;
      }
    }
    if (last) notes.push(`The quote went again, but the files email didn't (${last instanceof Error ? last.message : String(last)}). Send them from the ⋯ menu's Email company files.`);
  }
  if (input.channels.sms) {
    try {
      // From the sender's own number only, as the email is from their address (2026-11-05).
      const number = await textFrom(person.email);
      if (!number) throw new Error(noNumberWords(person.email));
      await sendMessage(fromTheirNumber(resendSmsMessage(copy, to, from), number));
      sentTo.push("Text");
    } catch (e) {
      failed.push(`Text: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (sentTo.length === 0) return { ok: false, message: `Nothing was sent. ${failed.join(" ")}${turnedOn ? " The PDF download is now on their page." : ""}` };
  try {
    const how = `sent again by ${sentTo.join(" and ").toLowerCase()}${input.pdf ? ", with the PDF link" : ""}${pdfAttached && sentTo.includes("Email") ? ", PDF attached to the email" : ""}${turnedOn ? ", PDF download turned on" : ""}${filesSent ? `, then ${attach.map((f) => f.title).join(", ")} in a separate email from the office` : ""}`;
    const note = cleanStaffNote(raw && typeof raw === "object" ? (raw as Record<string, unknown>).staffNote : null);
    await updateRecord(T.versions, quote.id, authorFields(actor, new Date(), withNote(picked.as ? `${how}, as ${person.email}` : how, note), quote.editLog));
  } catch {
    notes.push("Airtable didn't record it in the history.");
  }
  return { ok: true, sentTo, pdf: input.pdf, warning: [...failed.map((f) => `Not sent by ${f}`), ...notes].join(" ") || null };
}

/** The quote's other versions that were sent: their links now say a newer quote replaced them. */
async function supersedeOlder(quoteRecordId: string, keep: string): Promise<void> {
  const quote = await listByIds(T.quotes, [quoteRecordId], [QUOTE.versions]);
  const versionIds = ids(quote[0]?.fields[QUOTE.versions]).filter((id) => id !== keep);
  if (versionIds.length === 0) return;
  const versions = await listByIds(T.versions, versionIds, [VERSION.status]);
  const older = versions.filter((v) => str(v.fields[VERSION.status]) === "Sent");
  if (older.length) await updateRecords(T.versions, older.map((v) => ({ id: v.id, fields: { [VERSION.status]: "Superseded" } })));
}

/**
 * After a quote is sent or marked sent, before any acceptance (Albert, 2026-11-17: "always live data from the quote
 * app"): GHL's opportunity value is what went out (sentValue()). Never on a quote already accepted, whose value is the
 * contract's. Returns what didn't happen, for the warning; never stops a send.
 */
async function recordValue(quote: Quote, copy: CustomerCopy): Promise<string[]> {
  const contactId = quote.link?.ghlContactId;
  const opportunityId = quote.link?.ghlOpportunityId;
  const total = sentValue(copy.options);
  if (total === null) return [];
  if (!contactId || !opportunityId) return ["GHL's value wasn't updated: the quote isn't linked to an opportunity."];
  try {
    // An accepted quote's value is its contract's; it stays.
    if (quote.link?.quoteRecordId && (await loadContract(quote.link.quoteRecordId))) return [];
    await sendToGhl(buildValue({ contactId, opportunityId, total }));
    return [];
  } catch (e) {
    return [`GHL's value wasn't updated (${e instanceof Error ? e.message : String(e)}). Set it to ${total.toFixed(2)} on the opportunity.`];
  }
}

/** After a change is sent: it is the contract; the opportunity's value is its total with HST. Returns what didn't happen, for the warning. */
async function recordContract(quote: Quote, copy: CustomerCopy, link: string): Promise<string[]> {
  const notes: string[] = [];
  // Who the contract had before this change, so a contractor swap can follow into Notion (2026-12-06, ./wonFill.ts).
  const before = quote.link?.notionProjectUrl ? await assignedBefore(quote.link.quoteRecordId) : null;
  try {
    const contract = fromChange(quote.id, copy);
    await updateRecord(T.quotes, quote.link!.quoteRecordId, { [QUOTE.contractVersion]: [quote.id], ...(contract ? { [QUOTE.contract]: serializeContract(contract) } : {}) });
  } catch {
    notes.push("The quote couldn't be pointed at this change as its contract; set Contract Version in Airtable.");
  }
  // Its materials bought outside Lightspeed follow the change into Project Costs (2026-12-02), after the answer.
  const l = quote.link;
  if (l?.notionProjectUrl) {
    const wanted = externalFor(changeOptions(quote));
    const occasion = `change ${quote.changeNo ?? ""} sent`.replace("  ", " ");
    after(() => pushExternal({ quoteRecordId: l.quoteRecordId, projectUrl: l.notionProjectUrl, ref: l.projectNumber ?? l.quoteNumber, wanted, occasion }).then((r) => { if (!r.ok) console.error("external costs on change", l.quoteRecordId, r.message); }));
  }
  fillOnChange(quote, quote.options, before);
  const contactId = quote.link?.ghlContactId;
  const opportunityId = quote.link?.ghlOpportunityId;
  if (!contactId || !opportunityId) return [...notes, "GHL's value wasn't updated: the quote isn't linked to an opportunity."];
  try {
    await sendToGhl(buildContract({ contactId, opportunityId, total: copy.options[0].totals.total, link: staffQuoteLink(quote.id) ?? link }));
  } catch (e) {
    notes.push(`GHL's value wasn't updated (${e instanceof Error ? e.message : String(e)}). Set it to ${copy.options[0].totals.total.toFixed(2)} on the opportunity.`);
  }
  return notes;
}

