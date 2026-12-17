import { formatOf, type DocFormat, type PickDoc } from "./docs";

/**
 * Files uploaded by hand, and the quote itself as a PDF, in the files a quote emails (Albert, 2026-12-17: "an additional
 * manual upload in the 'attach' files send to customer a custom attachement? Also an option to attach the quote as a PDF
 * there too"; vault `05_decisions/2026-12-17-quote-attach-upload-and-quote-pdf`). Pure: Airtable's attachment objects in,
 * picker entries and file names out. `src/lib/quotes/companyFiles.ts` reads and writes them.
 *
 * An upload is kept on the quote (Quotes → Customer Attachments), so it can be ticked again on a later send. Its kind is
 * `up-` and the attachment's own id; the quote's PDF is the one kind `quote-pdf`.
 */

export const QUOTE_PDF_KIND = "quote-pdf";
export const UPLOAD_KIND = /^up-(att[A-Za-z0-9]{14})$/;

/** Vercel takes a request of about 4.5 MB, and Airtable's upload host 5 MB: 4 MB leaves room for the form around it. */
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
/** What an upload may be: what the file route serves and GHL attaches. */
export const UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
/** At most this many kept on one quote, so the list stays a list. */
export const UPLOADS_MAX = 20;

export type UploadRow = { id: string; filename: string; size: number | null; format: DocFormat; url: string };

export const uploadKind = (attId: string) => `up-${attId}`;
export const attOfKind = (kind: string): string | null => UPLOAD_KIND.exec(kind)?.[1] ?? null;

/** Quotes → Customer Attachments as rows: only a PDF, JPG or PNG with an address; oldest first, as Airtable keeps them. */
export function uploadRows(raw: unknown): UploadRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: UploadRow[] = [];
  for (const a of raw as Record<string, unknown>[]) {
    const format = formatOf(a?.type);
    if (!format || typeof a.id !== "string" || !/^att[A-Za-z0-9]{14}$/.test(a.id) || typeof a.url !== "string") continue;
    rows.push({ id: a.id, filename: typeof a.filename === "string" && a.filename.trim() ? a.filename.trim() : "File", size: typeof a.size === "number" ? a.size : null, format, url: a.url });
  }
  return rows;
}

/** "240 KB", "1.8 MB". */
export function sizeWords(bytes: number | null): string {
  if (bytes === null) return "";
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** What the picker shows for each upload, newest first. */
export function uploadPicks(rows: readonly UploadRow[]): PickDoc[] {
  return [...rows].reverse().map((r) => ({ kind: uploadKind(r.id), title: titleOf(r.filename), note: `Uploaded to this quote · ${r.format === "pdf" ? "PDF" : "Picture"}`, chip: sizeWords(r.size), stale: false }));
}

/** The name shown and put in the email: the file's own, without its extension. */
export function titleOf(filename: string): string {
  return filename.replace(/\.(pdf|jpe?g|png)$/i, "").replace(/[_]+/g, " ").trim().slice(0, 80) || "File";
}

/** The name at the end of its link (`FILE_NAME` in token.ts): letters, digits and dashes, then the format's extension. */
export function downloadNameOf(filename: string, format: DocFormat): string {
  const stem = titleOf(filename).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "File";
  return `${stem}.${format}`;
}

/** Why an upload can't be kept, or null. Checked in the browser for a quick answer and again on the server. */
export function uploadProblem(file: { type: string; size: number }, kept: number): string | null {
  if (!(UPLOAD_TYPES as readonly string[]).includes(file.type)) return "Only a PDF, JPG or PNG can be attached. Save a Word file as a PDF first.";
  if (file.size <= 0) return "That file is empty.";
  if (file.size > UPLOAD_MAX_BYTES) return `That file is ${sizeWords(file.size)}; the limit is 4 MB. Shrink it or save a smaller PDF.`;
  if (kept >= UPLOADS_MAX) return `This quote already has ${UPLOADS_MAX} uploaded files. Remove one first.`;
  return null;
}

/** The quote's PDF as the picker shows it: which version, and whether it is the signed accepted one. */
export function quotePdfPick(v: { quoteNumber: string | null; version: number | null; accepted: boolean }, onSend = false): PickDoc {
  return {
    kind: QUOTE_PDF_KIND,
    title: quotePdfTitle(v),
    note: onSend ? "Attached to the quote's own email; their quote page offers it too" : v.accepted ? "The signed accepted PDF, as their link has it" : "The PDF of the quote they were sent",
    chip: "PDF",
    stale: false,
  };
}

export function quotePdfTitle(v: { quoteNumber: string | null; version: number | null; accepted: boolean }): string {
  return `Quote ${v.quoteNumber ?? ""}${v.version !== null ? ` v${v.version}` : ""}${v.accepted ? " (accepted)" : ""}`.replace(/\s+/g, " ").trim();
}
