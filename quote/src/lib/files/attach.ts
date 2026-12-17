import "server-only";
import { getRecord } from "@/lib/airtable/client";
import { QUOTE, T } from "@/lib/airtable/fields";
import type { AttachedFile } from "@/lib/send/plan";
import { docsFor } from "./docs";
import { companyDocs } from "./live";
import { fileLink } from "./token";
import { attOfKind, downloadNameOf, titleOf, uploadRows, type UploadRow } from "./uploads";

/**
 * The company files for the kinds asked for (2026-12-07), each with the lasting address its attachment is fetched from
 * (`/d/…` on the customer deployment). Staff deployment only: `companyDocs()` reads nothing on the customer one. A kind
 * no longer offered is dropped; `missing` names any that couldn't be given an address (the gallery key or the customer
 * address isn't set), so the caller can say so instead of sending without it.
 */
export async function attachedFiles(kinds: readonly string[]): Promise<{ files: AttachedFile[]; missing: string[] }> {
  if (kinds.length === 0) return { files: [], missing: [] };
  const files: AttachedFile[] = [];
  const missing: string[] = [];
  for (const d of docsFor(await companyDocs(), kinds)) {
    const url = fileLink(d);
    if (url) files.push({ title: d.title, url, ...(d.format !== "pdf" ? { picture: true } : {}) });
    else missing.push(d.title);
  }
  return { files, missing };
}

/** The files uploaded to a quote by hand (2026-12-17), oldest first. Reads one row; never writes. */
export async function quoteUploads(quoteRecordId: string): Promise<UploadRow[]> {
  if (!/^rec[A-Za-z0-9]{14}$/.test(quoteRecordId)) return [];
  return uploadRows((await getRecord(T.quotes, quoteRecordId)).fields[QUOTE.customerAttachments]);
}

/**
 * The uploads among the kinds asked for (2026-12-17), each with its signed `/d/u…` address. `gone` counts kinds whose file
 * was removed since the picker opened; `missing` names any that couldn't be given an address.
 */
export async function attachedUploads(quoteRecordId: string, kinds: readonly string[]): Promise<{ files: AttachedFile[]; missing: string[]; gone: number }> {
  const wanted = kinds.map(attOfKind).filter((a): a is string => Boolean(a));
  if (wanted.length === 0) return { files: [], missing: [], gone: 0 };
  const rows = await quoteUploads(quoteRecordId);
  const files: AttachedFile[] = [];
  const missing: string[] = [];
  let gone = 0;
  for (const att of wanted) {
    const r = rows.find((x) => x.id === att);
    if (!r) {
      gone++;
      continue;
    }
    const url = fileLink({ ref: `u${quoteRecordId}${r.id}`, downloadName: downloadNameOf(r.filename, r.format) });
    if (url) files.push({ title: titleOf(r.filename), url, ...(r.format !== "pdf" ? { picture: true } : {}) });
    else missing.push(titleOf(r.filename));
  }
  return { files, missing, gone };
}
