import "server-only";
import type { AttachedFile } from "@/lib/send/plan";
import { docsFor } from "./docs";
import { companyDocs } from "./live";
import { fileLink } from "./token";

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
