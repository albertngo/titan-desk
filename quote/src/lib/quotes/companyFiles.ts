import "server-only";
import { getRecord, listByIds, updateRecord, uploadAttachment } from "@/lib/airtable/client";
import { QUOTE, T, VERSION } from "@/lib/airtable/fields";
import { parseAcceptance } from "@/lib/accept/plan";
import { requireQuoterPerson } from "@/lib/auth";
import { attachedFiles, attachedUploads, quoteUploads } from "@/lib/files/attach";
import { pickable, type PickDoc } from "@/lib/files/docs";
import { attOfKind, QUOTE_PDF_KIND, quotePdfPick, quotePdfTitle, uploadPicks, uploadProblem } from "@/lib/files/uploads";
import { acceptedPdfName, offersPdf, parseCopy, pdfName, serializeCopy } from "@/lib/send/copy";
import { customerLinks, isToken, type AttachedFile } from "@/lib/send/plan";
import { ids, str } from "./values";
import { readFilesEmail, sentWords } from "@/lib/files/emailPlan";
import { companyDocs } from "@/lib/files/live";
import { addContactNote, makeConfigured, sendMessage } from "@/lib/make/client";
import { companyFilesEmailMessage, officeFromAttempts } from "@/lib/send/plan";
import { authorFields } from "./history";
import { getQuote } from "./load";
import { refreshFromGhl } from "./refresh";
import { customerBase, letterhead } from "./send";

/**
 * Email company files (Albert, 2026-12-07: "a button that will email out to the contact selected files... things from
 * the Company Files (Warranty, Insurance and Terms) section (or others added on later)"; vault
 * `05_decisions/2026-12-07-quote-email-company-files`). The editor's popup: the documents ticked go to the quote's GHL
 * contact as attached PDFs ("PDFs"), Cc'd to any addresses typed. From the office, the person signed in cc'd (Albert,
 * 2026-12-07: so a condo board it is forwarded to replies to the shared inbox). Site sheets and staff guides are never offered. Afterwards a GHL contact note and an Edit Log line on the version say what went.
 */

const REC_ID = /^rec[A-Za-z0-9]{14}$/;

/**
 * `uploads`: files uploaded to this quote by hand; `quotePdf`: the quote's own PDF, or null with `quotePdfWhy` when no
 * version has gone to the customer yet (2026-12-17).
 */
export type CompanyFilesPick =
  | { ok: true; docs: PickDoc[]; uploads: PickDoc[]; quotePdf: PickDoc | null; quotePdfWhy: string | null; to: { name: string | null; email: string | null } }
  | { ok: false; message: string };
export type UploadsResult = { ok: true; uploads: PickDoc[]; kind?: string } | { ok: false; message: string };
export type CompanyFilesSent = { ok: true; message: string } | { ok: false; message: string };

/** What the popup offers, and who it would go to. */
export async function companyFilesPick(versionId: string): Promise<CompanyFilesPick> {
  await requireQuoterPerson();
  if (!REC_ID.test(versionId)) return { ok: false, message: "That request didn't make sense. Reload the page." };
  const quote = await getQuote(versionId);
  if (!quote?.link?.ghlContactId) return { ok: false, message: "This quote isn't on a GHL contact yet, so there's no one to email." };
  // Company files can be unreadable for a minute; the uploads and the quote's PDF still go (2026-12-17).
  const docs = pickable(await companyDocs().catch(() => []));
  const uploads = uploadPicks(await quoteUploads(quote.link.quoteRecordId).catch(() => []));
  const pdf = await pdfVersion(quote.link.quoteRecordId, versionId).catch(() => null);
  const name = [quote.link.firstName, quote.link.lastName].filter(Boolean).join(" ") || quote.link.displayName || null;
  return {
    ok: true,
    docs,
    uploads,
    quotePdf: pdf ? quotePdfPick({ quoteNumber: quote.link.quoteNumber, version: pdf.version, accepted: pdf.accepted }) : null,
    quotePdfWhy: pdf ? null : "Send the quote first: its PDF can go once a version is out with the customer.",
    to: { name, email: quote.link.email },
  };
}

/* ---------- the quote's own PDF (2026-12-17) ---------- */

type PdfVersion = { id: string; version: number | null; accepted: boolean; token: string; copyText: string };

/**
 * Which version's PDF goes (Albert, 2026-12-17: "an option to attach the quote as a PDF there too"): the version open in
 * the editor if it is out with the customer (Sent, Accepted or Won); otherwise the quote's newest accepted one, then its
 * newest sent one. A draft has no PDF of its own to send: it isn't the customer's yet.
 */
async function pdfVersion(quoteRecordId: string, preferId: string): Promise<PdfVersion | null> {
  const versionIds = ids((await listByIds(T.quotes, [quoteRecordId], [QUOTE.versions]))[0]?.fields[QUOTE.versions]);
  if (!versionIds.length) return null;
  const rows = await listByIds(T.versions, versionIds, [VERSION.status, VERSION.sentAt, VERSION.version, VERSION.customerToken, VERSION.customerCopy, VERSION.acceptance]);
  const out: (PdfVersion & { sentAt: string })[] = [];
  for (const r of rows) {
    const status = str(r.fields[VERSION.status]);
    const token = str(r.fields[VERSION.customerToken]);
    const copyText = str(r.fields[VERSION.customerCopy]);
    if (!status || !["Sent", "Accepted", "Won"].includes(status) || !isToken(token) || !copyText || !parseCopy(copyText)) continue;
    const accepted = status !== "Sent";
    if (accepted) {
      const a = parseAcceptance(str(r.fields[VERSION.acceptance]));
      if (!a || a.cancelled) continue;
    }
    const n = r.fields[VERSION.version];
    out.push({ id: r.id, version: typeof n === "number" ? n : null, accepted, token: token!, copyText, sentAt: str(r.fields[VERSION.sentAt]) ?? "" });
  }
  const pick = out.find((v) => v.id === preferId) ?? [...out].sort((a, b) => Number(b.accepted) - Number(a.accepted) || b.sentAt.localeCompare(a.sentAt))[0];
  return pick ?? null;
}

/**
 * The quote's PDF as an attachment: the address on its customer link (`/c/<token>/<file>.pdf`), the signed accepted PDF
 * once accepted. A Sent version whose page didn't offer the PDF gets it turned on, as Send again's Include the PDF does
 * (2026-10-30): the file they now hold is downloadable from their page too. `turnedOn` says so for the history.
 */
async function quotePdfFile(quoteRecordId: string, preferId: string, quoteNumber: string | null): Promise<{ file: AttachedFile; versionId: string; turnedOn: boolean } | { message: string }> {
  const base = customerBase();
  if (!base) return { message: "The customer link address (QUOTE_CUSTOMER_URL) isn't set for this deployment, so the quote's PDF can't be attached." };
  const v = await pdfVersion(quoteRecordId, preferId);
  if (!v) return { message: "The quote hasn't gone to the customer yet, so there's no PDF of it to attach. Send the quote first." };
  let copy = parseCopy(v.copyText)!;
  let turnedOn = false;
  if (!v.accepted && !offersPdf(copy)) {
    copy = { ...copy, pdf: true };
    await updateRecord(T.versions, v.id, { [VERSION.customerCopy]: serializeCopy(copy) });
    turnedOn = true;
  }
  const { pdfUrl } = customerLinks(base, v.token, v.accepted ? acceptedPdfName(copy) : pdfName(copy));
  return { file: { title: quotePdfTitle({ quoteNumber, version: v.version, accepted: v.accepted }), url: pdfUrl }, versionId: v.id, turnedOn };
}

/* ---------- files uploaded by hand (2026-12-17) ---------- */

async function quoteOf(versionId: string): Promise<{ quoteRecordId: string } | { message: string }> {
  if (!REC_ID.test(versionId)) return { message: "That request didn't make sense. Reload the page." };
  const f = (await getRecord(T.versions, versionId).catch(() => null))?.fields;
  const quoteRecordId = f ? ids(f[VERSION.quote])[0] : null;
  return quoteRecordId ? { quoteRecordId } : { message: "This version no longer exists." };
}

/**
 * Keep a file on the quote to email the customer (Albert, 2026-12-17: "an additional manual upload"): Quotes → Customer
 * Attachments, through Airtable's upload host. The route (`/api/attachment`) has the bytes; this checks them again.
 */
export type UploadedFile = { name: string; type: string; bytes: Buffer };

export async function uploadQuoteFile(versionId: string, file: UploadedFile): Promise<UploadsResult> {
  await requireQuoterPerson();
  const q = await quoteOf(versionId);
  if ("message" in q) return { ok: false, message: q.message };
  const before = await quoteUploads(q.quoteRecordId);
  const problem = uploadProblem({ type: file.type, size: file.bytes.byteLength }, before.length);
  if (problem) return { ok: false, message: problem };
  if (!sniffs(file.bytes, file.type)) return { ok: false, message: "That file doesn't look like the PDF or picture its name says. Save it again and retry." };
  const filename = file.name.replace(/[\/\u0000-\u001f]+/g, " ").trim().slice(0, 120) || "File";
  try {
    await uploadAttachment(T.quotes, q.quoteRecordId, QUOTE.customerAttachments, { contentType: file.type, filename, base64: file.bytes.toString("base64") });
  } catch (e) {
    return { ok: false, message: `The file couldn't be kept on the quote (${e instanceof Error ? e.message : String(e)}). Try again.` };
  }
  const after = await quoteUploads(q.quoteRecordId);
  const added = after.find((r) => !before.some((b) => b.id === r.id));
  return { ok: true, uploads: uploadPicks(after), ...(added ? { kind: `up-${added.id}` } : {}) };
}

/** Take an upload off the quote (2026-12-17). Its link stops opening, so an email already sent can't fetch it again. */
export async function removeQuoteFile(versionId: string, kind: string): Promise<UploadsResult> {
  await requireQuoterPerson();
  const att = attOfKind(String(kind ?? ""));
  const q = await quoteOf(versionId);
  if ("message" in q) return { ok: false, message: q.message };
  if (!att) return { ok: false, message: "That request didn't make sense. Reload the page." };
  const raw = (await getRecord(T.quotes, q.quoteRecordId)).fields[QUOTE.customerAttachments];
  const all = Array.isArray(raw) ? (raw as { id?: unknown }[]).filter((a) => typeof a.id === "string") : [];
  if (all.some((a) => a.id === att)) {
    await updateRecord(T.quotes, q.quoteRecordId, { [QUOTE.customerAttachments]: all.filter((a) => a.id !== att).map((a) => ({ id: a.id })) });
  }
  return { ok: true, uploads: uploadPicks(await quoteUploads(q.quoteRecordId)) };
}

/** The first bytes match the type: %PDF, a JPEG's FF D8 FF, a PNG's signature. */
function sniffs(b: Buffer, type: string): boolean {
  if (type === "application/pdf") return b.subarray(0, 5).toString("latin1") === "%PDF-";
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/png") return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return false;
}

/**
 * Everything ticked, as attachments (2026-12-17): company files, then uploads, then the quote's PDF. Used by the popup;
 * the Send card puts the quote's PDF on the quote's own email instead (`sendQuote()`).
 */
async function everyFile(quoteRecordId: string, versionId: string, quoteNumber: string | null, kinds: readonly string[]): Promise<{ files: AttachedFile[]; turnedOn: boolean } | { message: string }> {
  const company = await attachedFiles(kinds.filter((k) => k !== QUOTE_PDF_KIND && !attOfKind(k)));
  const uploads = await attachedUploads(quoteRecordId, kinds);
  const missing = [...company.missing, ...uploads.missing];
  if (missing.length) return { message: `Not sent: ${missing.join(", ")} can't be attached on this deployment (the file links aren't set up). Nothing went.` };
  if (uploads.gone) return { message: "An uploaded file you ticked was removed since the popup opened. Reopen it and pick again." };
  const files = [...company.files, ...uploads.files];
  let turnedOn = false;
  if (kinds.includes(QUOTE_PDF_KIND)) {
    const pdf = await quotePdfFile(quoteRecordId, versionId, quoteNumber);
    if ("message" in pdf) return { message: `Not sent: ${pdf.message}` };
    files.push(pdf.file);
    turnedOn = pdf.turnedOn;
  }
  return { files, turnedOn };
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

  const every = await everyFile(quote.link.quoteRecordId, versionId, quote.link.quoteNumber, kinds);
  if ("message" in every) return { ok: false, message: every.message };
  const { files, turnedOn } = every;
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
  const words = `${sentWords(titles, cc, kinds.every((k) => k !== QUOTE_PDF_KIND && !attOfKind(k)) ? "company files" : "files")}${turnedOn ? "; PDF download turned on on their quote page" : ""}`;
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
